import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
const h = vi.hoisted(() => ({ root: '', failCommit: false, run: null as null | (() => Promise<unknown>) }));
vi.mock('node:fs/promises', async (original) => {
  const actual = await original<typeof import('node:fs/promises')>();
  return { ...actual, rename: async (from: string, to: string) => {
    if (h.failCommit && to.endsWith('index.json')) throw new Error('simulated disk failure');
    return actual.rename(from, to);
  } };
});
vi.mock('../paths', () => ({ paths: { knowledgeDir: (id: string) => path.join(h.root, id) } }));
vi.mock('../chat/sdk', () => ({ CHAT_MODEL: 'fallback' }));
vi.mock('../llm', () => ({ buildLlmProvider: async () => ({ call: async () => h.run!() }) }));
import { addKnowledgeEntry, updateKnowledgeEntry, deleteKnowledgeEntry, compactKnowledge, restoreKnowledgeCompaction, listKnowledge, readKnowledgeEntry } from './knowledgeStore';
import { _resetScopeBarrierForTests, noteScopeChanged } from '../profile/scopeBarrier';

function deferred() {
  let release!: (value: unknown) => void;
  const promise = new Promise((resolve) => { release = resolve; });
  return { promise, release };
}
const result = { content: [{ type: 'text', text: 'A compact summary.' }] };

describe('snapshot-safe knowledge compaction', () => {
  beforeEach(async () => {
    h.root = await mkdtemp(path.join(os.tmpdir(), 'buddy-knowledge-'));
    h.run = async () => result;
    h.failCommit = false;
    _resetScopeBarrierForTests();
  });
  afterEach(async () => { await rm(h.root, { recursive: true, force: true }); });
  async function heldCompact() {
    const entered = deferred(); const reply = deferred();
    h.run = async () => { entered.release(null); return reply.promise; };
    const pending = compactKnowledge('buddy');
    // Install rejection observation before releasing asynchronous work.
    const outcome = pending.then((value) => ({ value, error: null }), (error: Error) => ({ value: null, error }));
    await entered.promise;
    return { outcome, release: () => reply.release(result) };
  }
  it.each(['add', 'edit', 'delete'] as const)('rejects a stale snapshot after %s', async (mutation) => {
    const entry = await addKnowledgeEntry('buddy', { title: 'Original', content: 'Original text' });
    const held = await heldCompact();
    if (mutation === 'add') await addKnowledgeEntry('buddy', { title: 'New', content: 'New text' });
    if (mutation === 'edit') await updateKnowledgeEntry('buddy', entry.id, { content: 'New text' });
    if (mutation === 'delete') await deleteKnowledgeEntry('buddy', entry.id);
    held.release();
    expect((await held.outcome).error?.message).toContain('KNOWLEDGE_COMPACTION_CONFLICT');
    const entries = await listKnowledge('buddy');
    expect(entries.some((e) => e.source === 'compacted')).toBe(false);
    expect(entries).toHaveLength(mutation === 'add' ? 2 : mutation === 'edit' ? 1 : 0);
    if (mutation === 'edit') expect((await readKnowledgeEntry('buddy', entry.id))?.content).toBe('New text');
  });
  it('restores originals from the bounded backup', async () => {
    const entry = await addKnowledgeEntry('buddy', { title: 'Original', content: 'Original text' });
    await compactKnowledge('buddy');
    expect(await listKnowledge('buddy')).toHaveLength(1);
    await restoreKnowledgeCompaction('buddy');
    expect((await readKnowledgeEntry('buddy', entry.id))?.content).toBe('Original text');
  });
  it('refuses to restore over edited compacted content', async () => {
    await addKnowledgeEntry('buddy', { title: 'Original', content: 'Original text' });
    const compacted = await compactKnowledge('buddy');
    await updateKnowledgeEntry('buddy', compacted.id, { content: 'My correction' });
    await expect(restoreKnowledgeCompaction('buddy')).rejects.toThrow('newer content');
    expect((await readKnowledgeEntry('buddy', compacted.id))?.content).toBe('My correction');
  });
  it('does not commit after account scope changes', async () => {
    await addKnowledgeEntry('buddy', { title: 'Original', content: 'Original text' });
    const held = await heldCompact(); noteScopeChanged(); held.release();
    expect((await held.outcome).error?.message).toContain('ACCOUNT_SWITCHING');
    expect((await listKnowledge('buddy'))[0].title).toBe('Original');
  });
  it('cancellation and provider failure preserve originals', async () => {
    const entry = await addKnowledgeEntry('buddy', { title: 'Original', content: 'Original text' });
    const controller = new AbortController(); controller.abort();
    await expect(compactKnowledge('buddy', { signal: controller.signal })).rejects.toThrow();
    h.run = async () => { throw new Error('offline'); };
    await expect(compactKnowledge('buddy')).rejects.toThrow('offline');
    expect((await readKnowledgeEntry('buddy', entry.id))?.content).toBe('Original text');
  });
  it('cancellation during inference preserves originals', async () => {
    const entry = await addKnowledgeEntry('buddy', { title: 'Original', content: 'Original text' });
    const entered = deferred(); const reply = deferred();
    h.run = async () => { entered.release(null); return reply.promise; };
    const controller = new AbortController();
    const pending = compactKnowledge('buddy', { signal: controller.signal });
    const rejected = expect(pending).rejects.toThrow();
    await entered.promise; controller.abort(); reply.release(result); await rejected;
    expect((await readKnowledgeEntry('buddy', entry.id))?.content).toBe('Original text');
  });
  it('a failed later compaction preserves the last successful restore point', async () => {
    const entry = await addKnowledgeEntry('buddy', { title: 'Original', content: 'Original text' });
    await compactKnowledge('buddy');
    h.failCommit = true;
    await expect(compactKnowledge('buddy')).rejects.toThrow('simulated disk failure');
    h.failCommit = false;
    await restoreKnowledgeCompaction('buddy');
    expect((await readKnowledgeEntry('buddy', entry.id))?.content).toBe('Original text');
  });
  it('a failing manifest commit keeps the original files and backup recoverable', async () => {
    const entry = await addKnowledgeEntry('buddy', { title: 'Original', content: 'Original text' });
    const held = await heldCompact();
    h.failCommit = true;
    held.release();
    expect((await held.outcome).error?.message).toContain('simulated disk failure');
    expect((await listKnowledge('buddy'))[0].id).toBe(entry.id);
    expect(await readFile(path.join(h.root, 'buddy', `${entry.id}.md`), 'utf8')).toBe('Original text');
  });
});
