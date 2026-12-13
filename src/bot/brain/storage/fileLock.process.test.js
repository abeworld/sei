import { describe, it, expect, afterEach } from 'vitest'
import { fork } from 'node:child_process'
import { mkdtemp, readFile, writeFile, rm, utimes, access } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { withMemoryFileLock } from './fileLock.js'

const children = []
const directories = []
afterEach(async () => {
  await Promise.all(children.splice(0).map(async ({ child, exited }) => {
    if (child.exitCode === null) child.kill()
    await exited
  }))
  await Promise.all(directories.splice(0).map(dir => rm(dir, { recursive: true, force: true })))
})

async function memoryFile() {
  const dir = await mkdtemp(join(tmpdir(), 'sei-memory-process-'))
  directories.push(dir)
  const file = join(dir, 'MEMORY.md')
  await writeFile(file, '# Memory\n\n')
  return file
}

function writer(args) {
  const child = fork(fileURLToPath(new URL('./fixtures/memoryWriter.mjs', import.meta.url)), [JSON.stringify(args)], {
    execArgv: [], silent: true,
  })
  let stderr = ''
  child.stderr.on('data', data => { stderr += data })
  const events = []
  const listeners = new Set()
  child.on('message', event => {
    events.push(event)
    for (const listener of listeners) listener(event)
  })
  const exited = new Promise(resolve => child.once('exit', code => resolve({ code, stderr })))
  const waitFor = (name) => {
    const existing = events.find(e => e.event === name)
    if (existing) return Promise.resolve(existing)
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { listeners.delete(listener); reject(new Error(`No ${name}: ${stderr}`)) }, 5000)
      const listener = event => {
        if (event.event !== name) return
        clearTimeout(timer)
        listeners.delete(listener)
        resolve(event)
      }
      listeners.add(listener)
    })
  }
  const result = { child, events, waitFor, exited }
  children.push(result)
  return result
}

describe('shared memory transactions across real processes', () => {
  it('serializes read-modify-replace and preserves both acknowledged app/game memories', async () => {
    const file = await memoryFile()
    const a = writer({ file, text: 'app fact' })
    const b = writer({ file, text: 'game fact' })
    const first = await Promise.race([a.waitFor('snapshot').then(() => a), b.waitFor('snapshot').then(() => b)])
    const second = first === a ? b : a
    // While one process is paused after its read, the other's read must not
    // start. Without the cross-process lock both snapshot barriers are reached.
    await new Promise(resolve => setTimeout(resolve, 75))
    expect(second.events.some(e => e.event === 'snapshot')).toBe(false)
    first.child.send('continue')
    await second.waitFor('snapshot')
    second.child.send('continue')
    expect(await a.waitFor('done')).toMatchObject({ written: 1 })
    expect(await b.waitFor('done')).toMatchObject({ written: 1 })
    expect((await a.exited).code).toBe(0)
    expect((await b.exited).code).toBe(0)
    const active = await readFile(file, 'utf8')
    const archive = await readFile(file.replace('.md', '.archive.md'), 'utf8')
    for (const text of ['app fact', 'game fact']) {
      expect(active).toContain(text)
      expect(archive).toContain(text)
    }
  })

  it('releases the transaction after failure and can create a missing memory file', async () => {
    const file = await memoryFile()
    await expect(withMemoryFileLock(file, async () => { throw new Error('write failed') })).rejects.toThrow('write failed')
    const missing = join(directories.at(-1), 'first-session', 'new.md')
    await withMemoryFileLock(missing, () => writeFile(missing, 'new memory'))
    expect(await readFile(missing, 'utf8')).toBe('new memory')
    await expect(access(`${file}.lock`)).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('recovers the stale lock left by a killed process', async () => {
    const file = await memoryFile()
    const held = writer({ file, mode: 'hold' })
    await held.waitFor('locked')
    held.child.kill('SIGKILL')
    await held.exited
    // Advance only the orphan's filesystem timestamp, avoiding a 10s test wait.
    const old = new Date(Date.now() - 60_000)
    await utimes(`${file}.lock`, old, old)
    await withMemoryFileLock(file, () => writeFile(file, 'recovered'))
    expect(await readFile(file, 'utf8')).toBe('recovered')
  })
})
