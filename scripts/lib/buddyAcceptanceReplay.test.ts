import { describe, expect, it } from 'vitest';
import { ACCEPTANCE_CASES, ACCEPTANCE_REPLAY_REPLIES } from './buddyAcceptanceCases';
import { replayAcceptanceReport } from './buddyAcceptanceReplay';

const sourceReport = () => ({
  schemaVersion: 1, status: 'complete', requests: 6,
  results: ACCEPTANCE_CASES.map((scenario, index) => ({
    scenario: scenario.id, raw: ACCEPTANCE_REPLAY_REPLIES[index], model: 'synthetic-model', effort: 'high',
    passed: index !== 1 && index !== 3, guard: index === 1 ? 'unsupported-death' : null,
    checks: { original: index !== 1 && index !== 3 }, spoken: 'Original guarded output retained verbatim.',
  })),
});
describe('offline saved-answer replay', () => {
  it('reuses exactly the same six raw answers and retains their original evaluations', () => {
    const source = sourceReport(), snapshot = structuredClone(source);
    const replay = replayAcceptanceReport(source, { path: '/synthetic/original.json', sha256: 'synthetic-hash' });
    expect(replay.requests).toBe(0);
    expect(replay.source).toMatchObject({ requests: 6, passed: 4 });
    expect(replay.results.every(result => result.passed)).toBe(true);
    expect(replay.results.map(result => result.raw)).toEqual(source.results.map(result => result.raw));
    expect(replay.results[1].originalEvaluation).toMatchObject({ passed: false, guard: 'unsupported-death', spoken: 'Original guarded output retained verbatim.' });
    expect(replay.journal).toEqual([expect.objectContaining({ kind: 'offline-replay', sourceRequests: 6, networkRequests: 0 })]);
    expect(source).toEqual(snapshot);
  });

  it('refuses incomplete or duplicate scenario reports', () => {
    expect(() => replayAcceptanceReport({ ...sourceReport(), requests: 5 }, { path: '', sha256: '' })).toThrow('completed six-request');
    const duplicate = sourceReport();
    duplicate.results[1].scenario = duplicate.results[0].scenario;
    expect(() => replayAcceptanceReport(duplicate, { path: '', sha256: '' })).toThrow('exactly once');
  });
});
