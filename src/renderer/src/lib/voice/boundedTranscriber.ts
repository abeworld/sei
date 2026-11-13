/** One running local inference and one replaceable waiting clip. No unbounded audio queue. */
export type TranscriptionDrop = 'superseded' | 'expired' | 'oversized' | 'cancelled';
export function boundedTranscriber<T>(options: {
  run: (value: T) => Promise<string>;
  dropped: (id: number, reason: TranscriptionDrop) => void;
  completed: (id: number, text: string) => void;
  now?: () => number;
  maxAgeMs?: number;
}) {
  const now = options.now ?? Date.now;
  const maxAge = options.maxAgeMs ?? 15_000;
  let active = false;
  let epoch = 0;
  let pending: { id: number; value: T; at: number } | null = null;
  async function start(job: NonNullable<typeof pending>): Promise<void> {
    active = true;
    const generation = epoch;
    try {
      if (now() - job.at >= maxAge) options.dropped(job.id, 'expired');
      else {
        const text = await options.run(job.value).catch(() => '');
        if (generation !== epoch) options.dropped(job.id, 'cancelled');
        else if (now() - job.at >= maxAge) options.dropped(job.id, 'expired');
        else options.completed(job.id, text);
      }
    } finally {
      active = false;
      const next = pending;
      pending = null;
      if (next) void start(next);
    }
  }
  return {
    submit(id: number, value: T) {
      const job = { id, value, at: now() };
      if (!active) void start(job);
      else {
        if (pending) options.dropped(pending.id, 'superseded');
        pending = job;
      }
    },
    cancel() {
      epoch++;
      if (pending) options.dropped(pending.id, 'cancelled');
      pending = null;
    },
  };
}
