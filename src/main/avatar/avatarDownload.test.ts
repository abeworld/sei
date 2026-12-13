import { describe, expect, it, vi } from 'vitest';
import { downloadAvatarZip } from './avatarDownload';

describe('avatar download bounds', () => {
  it('rejects a declared oversize body before reading it', async () => {
    const cancel = vi.fn();
    const response = new Response(new ReadableStream({ cancel }), { headers: { 'content-length': '100' } });
    const fetchImpl = vi.fn(async () => response);
    await expect(downloadAvatarZip('https://synthetic/avatar.zip', 5, new AbortController().signal, fetchImpl as typeof fetch)).rejects.toThrow('too large');
    expect(cancel).toHaveBeenCalled();
  });

  it('enforces the limit while reading a chunked body and cancels the producer', async () => {
    const cancel = vi.fn();
    const response = new Response(new ReadableStream({
      start(controller) { controller.enqueue(new Uint8Array([1, 2, 3])); controller.enqueue(new Uint8Array([4, 5, 6])); },
      cancel,
    }));
    await expect(downloadAvatarZip('https://synthetic/avatar.zip', 5, new AbortController().signal, vi.fn(async () => response) as typeof fetch)).rejects.toThrow('too large');
    expect(cancel).toHaveBeenCalled();
  });

  it('cancels a stalled body when the initiating account ends', async () => {
    const cancel = vi.fn();
    const response = new Response(new ReadableStream({ cancel }));
    const controller = new AbortController();
    const download = downloadAvatarZip('https://synthetic/avatar.zip', 5, controller.signal, vi.fn(async () => response) as typeof fetch);
    const rejected = expect(download).rejects.toThrow('account ended');
    await Promise.resolve();
    controller.abort(new Error('account ended'));
    await rejected;
    expect(cancel).toHaveBeenCalled();
  });

  it('returns an exact in-bound payload', async () => {
    const bytes = new Uint8Array([1, 2, 3]);
    const result = await downloadAvatarZip('https://synthetic/avatar.zip', 3, new AbortController().signal, vi.fn(async () => new Response(bytes)) as typeof fetch);
    expect(result).toEqual(Buffer.from(bytes));
  });
});
