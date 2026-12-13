/** Download a model zip without buffering an unbounded body in Electron main. */
export async function downloadAvatarZip(
  url: string,
  maxBytes: number,
  signal: AbortSignal,
  fetchImpl: typeof fetch = fetch,
): Promise<Buffer> {
  const boundedSignal = AbortSignal.any([signal, AbortSignal.timeout(60_000)]);
  const response = await fetchImpl(url, { signal: boundedSignal });
  if (!response.ok) throw new Error(`avatar download failed: ${response.status}`);
  if (Number(response.headers.get('content-length')) > maxBytes) {
    await response.body?.cancel();
    throw new Error('avatar zip too large');
  }
  if (!response.body) throw new Error('avatar download returned no body');
  const reader = response.body.getReader();
  const abort = () => { void reader.cancel(boundedSignal.reason).catch(() => {}); };
  boundedSignal.addEventListener('abort', abort, { once: true });
  const chunks: Buffer[] = [];
  let total = 0;
  try {
    for (;;) {
      boundedSignal.throwIfAborted();
      const { done, value } = await reader.read();
      boundedSignal.throwIfAborted();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) throw new Error('avatar zip too large');
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks, total);
  } finally {
    boundedSignal.removeEventListener('abort', abort);
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
