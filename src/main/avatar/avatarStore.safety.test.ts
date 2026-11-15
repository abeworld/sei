import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, readFile, readdir, rename, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';

const failures = vi.hoisted(() => ({ write: false, rename: false }));
vi.mock('electron', () => ({ app: { getPath: () => '/synthetic' } }));
vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>();
  return {
    ...actual,
    writeFile: async (...args: Parameters<typeof actual.writeFile>) => {
      if (failures.write && String(args[0]).includes('.staging-')) throw new Error('synthetic disk full');
      return actual.writeFile(...args);
    },
    rename: async (...args: Parameters<typeof actual.rename>) => {
      if (failures.rename && String(args[0]).includes('.staging-')) throw new Error('synthetic rename failed');
      return actual.rename(...args);
    },
  };
});

import { _setUserDataOverride, paths, setActiveScope } from '../paths';
import { _resetScopeBarrierForTests } from '../profile/scopeBarrier';
import { getAvatarManifest, importAvatarZip } from './avatarStore';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const CHARACTER = '33333333-3333-4333-8333-333333333333';
let root: string;
beforeEach(async () => {
  _resetScopeBarrierForTests();
  root = await mkdtemp(path.join(tmpdir(), 'sei-avatar-safety-'));
  _setUserDataOverride(root);
  setActiveScope(A);
  failures.write = failures.rename = false;
});
afterEach(async () => {
  failures.write = failures.rename = false;
  _resetScopeBarrierForTests();
  setActiveScope('local');
  _setUserDataOverride(null);
  await rm(root, { recursive: true, force: true });
});

async function model(tag: string): Promise<Buffer> {
  const zip = new JSZip();
  zip.file('model.model3.json', JSON.stringify({ Version: 3, FileReferences: { Moc: 'model.moc3', Textures: ['texture.png'] } }));
  zip.file('model.moc3', tag);
  zip.file('texture.png', tag);
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

describe('avatar transactional ownership', () => {
  it('recovers the previous complete tree after a crash between swap renames', async () => {
    const original = await importAvatarZip(CHARACTER, await model('original'));
    const destination = paths.avatarsDir(CHARACTER);
    await rename(destination, `${destination}.previous`);
    expect(await getAvatarManifest(CHARACTER)).toEqual(original);
    expect(await readFile(path.join(destination, 'model.moc3'), 'utf8')).toBe('original');
  });
  it.each(['write', 'rename'] as const)('preserves the previous complete avatar after a staged %s failure', async (failure) => {
    const original = await importAvatarZip(CHARACTER, await model('original'));
    const destination = paths.avatarsDir(CHARACTER);
    failures[failure] = true;
    await expect(importAvatarZip(CHARACTER, await model('replacement'))).rejects.toThrow('synthetic');
    failures[failure] = false;
    expect(await getAvatarManifest(CHARACTER)).toEqual(original);
    expect(await readFile(path.join(destination, 'model.moc3'), 'utf8')).toBe('original');
    expect(await readdir(path.dirname(destination))).toEqual([CHARACTER]);
  });

  it('rejects an import whose account changes during zip parsing without overwriting either account', async () => {
    const oldA = await importAvatarZip(CHARACTER, await model('A-original'));
    setActiveScope(B);
    const oldB = await importAvatarZip(CHARACTER, await model('B-original'));
    setActiveScope(A);
    const zip = await model('A-replacement');
    const pending = importAvatarZip(CHARACTER, zip);
    setActiveScope(B);
    await expect(pending).rejects.toThrow('ACCOUNT_SWITCHING');
    expect(await getAvatarManifest(CHARACTER)).toEqual(oldB);
    expect(await readFile(path.join(paths.avatarsDir(CHARACTER), 'model.moc3'), 'utf8')).toBe('B-original');
    setActiveScope(A);
    expect(await getAvatarManifest(CHARACTER)).toEqual(oldA);
  });

  it('rejects excessive file counts before replacing the working avatar', async () => {
    const original = await importAvatarZip(CHARACTER, await model('original'));
    const zip = new JSZip();
    for (let i = 0; i < 513; i++) zip.file(`${i}.bin`, 'x');
    await expect(importAvatarZip(CHARACTER, await zip.generateAsync({ type: 'nodebuffer' }))).rejects.toThrow('too many files');
    expect(await getAvatarManifest(CHARACTER)).toEqual(original);
  });
});
