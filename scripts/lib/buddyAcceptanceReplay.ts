import { ACCEPTANCE_CASES, buildAcceptanceTurn, evaluateAcceptance } from './buddyAcceptanceCases';

/** Re-evaluate saved answers locally; this module has no account/provider path. */
export function replayAcceptanceReport(source: {
  schemaVersion: number; status: string; requests: number;
  results: Array<{ scenario: string; raw: string; model?: string; effort?: string; ms?: number; firstTextMs?: number; passed: boolean; checks?: unknown; guard?: unknown; spoken?: unknown }>;
}, provenance: { path: string; sha256: string }) {
  if (source.schemaVersion !== 1 || source.status !== 'complete' || source.requests !== 6 || source.results.length !== 6) {
    throw new Error('Replay requires a completed six-request acceptance report.');
  }
  const scenarios = new Map(ACCEPTANCE_CASES.map(scenario => [scenario.id, scenario]));
  const seen = new Set<string>();
  const results = source.results.map(original => {
    const scenario = scenarios.get(original.scenario);
    if (!scenario || seen.has(scenario.id) || typeof original.raw !== 'string') throw new Error('Replay requires each fixed scenario exactly once with its original raw answer.');
    seen.add(scenario.id);
    const { conversation } = buildAcceptanceTurn(scenario, { name: 'Offline replay', persona: { source: '', expanded: '' } });
    return {
      scenario: scenario.id, model: original.model, effort: original.effort,
      ms: original.ms, firstTextMs: original.firstTextMs, raw: original.raw,
      originalEvaluation: { passed: original.passed, checks: original.checks, guard: original.guard, spoken: original.spoken },
      ...evaluateAcceptance(scenario, original.raw, conversation),
    };
  });
  return {
    schemaVersion: 1, kind: 'offline-acceptance-replay', status: 'complete', requests: 0,
    source: { ...provenance, requests: source.requests, passed: source.results.filter(result => result.passed).length },
    journal: [{ kind: 'offline-replay', at: new Date().toISOString(), sourceSha256: provenance.sha256, sourceRequests: 6, networkRequests: 0 }],
    results,
  };
}
