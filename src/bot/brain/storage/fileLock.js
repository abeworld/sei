/**
 * Per-file in-process async mutex.
 *
 * Serializes read-modify-write sequences across ANY caller in the same Node
 * process so concurrent savePlayer / appendMemory on the SAME file path do
 * not lose updates.
 *
 * Main-only stores use withFileLock. Shared character memory uses
 * withMemoryFileLock below: main and each game utilityProcess have separate
 * module instances, so an in-process mutex cannot serialize their writes.
 *
 * Bounded memory: callers in this codebase target a handful of distinct
 * file paths (PLAYER.md, MEMORY.md). The internal Map only grows by distinct
 * filePath, so we do not aggressively GC tail entries — leaks are bounded
 * by the number of distinct paths the process ever locks.
 */

import path from 'node:path'
import { mkdir } from 'node:fs/promises'
import lockfile from 'proper-lockfile'

/** @type {Map<string, Promise<unknown>>} */
const tails = new Map()

/**
 * Run `fn` while holding an exclusive lock on `filePath`. Returns whatever
 * `fn` returns (or its resolved value). Errors propagate; the lock is
 * always released (the next chained caller runs regardless of whether the
 * previous caller resolved or rejected).
 *
 * @template T
 * @param {string} filePath
 * @param {() => Promise<T> | T} fn
 * @returns {Promise<T>}
 */
export async function withFileLock(filePath, fn) {
  const prev = tails.get(filePath) ?? Promise.resolve()
  // Always chain after prev — we want the next caller to run no matter what;
  // a previous error is the previous caller's concern.
  const run = prev.catch(() => {}).then(() => fn())
  // Update tail to a settled-state mirror of run so the next chained caller
  // does not need to defensively .catch() it themselves.
  tails.set(filePath, run.then(() => undefined, () => undefined))
  return run
}

/**
 * The transaction boundary for shared memory files, including their raw
 * archives and profile merges. Hold it across the read, change and replace;
 * never across a model call. The memory directory is created lazily, including
 * a first memory on a game surface with no earlier transcript row.
 * realpath:false also permits the first write.
 *
 * The local queue prevents same-process contenders from exhausting retries.
 * The filesystem lock serializes main and game processes. Its heartbeat and
 * stale recovery handle a crashed writer; acquisition is bounded at 15s.
 * A compromised lock is fail-closed (proper-lockfile's default), rather than
 * allowing a writer to continue under a lock owned by another process.
 *
 * This lock is not reentrant. Directory deletion/moves require the existing
 * session teardown gates; a lock file must never be removed under a writer.
 *
 * @template T
 * @param {string} filePath
 * @param {() => Promise<T> | T} fn
 * @returns {Promise<T>}
 */
export async function withMemoryFileLock(filePath, fn) {
  const target = path.resolve(filePath)
  const queueKey = process.platform === 'win32' ? target.toLowerCase() : target
  return withFileLock(queueKey, async () => {
    await mkdir(path.dirname(target), { recursive: true })
    const release = await lockfile.lock(target, {
      realpath: false,
      stale: 10_000,
      update: 2_000,
      retries: { retries: 80, factor: 1.2, minTimeout: 50, maxTimeout: 250, maxRetryTime: 15_000 },
    })
    try {
      return await fn()
    } finally {
      await release()
    }
  })
}
