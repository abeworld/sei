import { lstat, open, readdir, unlink } from 'node:fs/promises';
import path from 'node:path';

const stamp = /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z\.log$/;
const grid = /^grid-(?:user|start|idle|jolt)-latest\.jpg$/;

// Logs share a directory with other games. Require the exact companion, the
// router's timestamp and Buddy's opening line. Never read an entire trace.
async function hasBuddyHeader(file: string) {
  const handle = await open(file, 'r');
  try {
    const {buffer, bytesRead} = await handle.read(Buffer.alloc(96), 0, 96, 0);
    return /^\[\d\d:\d\d:\d\d\.\d{3}\] \[backseat\] Buddy session\r?\n/.test(
      buffer.toString('utf8', 0, bytesRead),
    );
  } finally {
    await handle.close();
  }
}

/** Best effort. Never recurse, follow links, or touch a profile or game folder. */
export async function cleanBuddyArtifacts(root: string, characterId: string, clearGrids: boolean) {
  if (!path.isAbsolute(root) || !/^[a-zA-Z0-9_-]{1,100}$/.test(characterId)) return;
  const prefix = 'backseat-' + characterId + '-';
  const base = await lstat(root).catch(() => null);
  if (!base?.isDirectory() || base.isSymbolicLink()) return;
  for (const folder of ['logs', 'backseat-debug']) {
    const logs = folder === 'logs';
    if (!logs && !clearGrids) continue;
    const dir = path.join(root, folder);
    const info = await lstat(dir).catch(() => null);
    if (!info?.isDirectory() || info.isSymbolicLink()) continue;
    for (const name of await readdir(dir).catch(() => [])) {
      if (logs ? !(name.startsWith(prefix) && stamp.test(name.slice(prefix.length))) : !grid.test(name)) continue;
      const file = path.join(dir, name);
      try {
        const entry = await lstat(file);
        if (!entry.isFile() || entry.isSymbolicLink() || entry.nlink !== 1) continue;
        if (logs && !await hasBuddyHeader(file)) continue;
        await unlink(file);
      } catch {
        // A locked file can wait for the next session.
      }
    }
  }
}
