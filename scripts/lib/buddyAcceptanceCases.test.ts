import { describe, expect, it } from 'vitest';
import { ACCEPTANCE_CASES, ACCEPTANCE_REPLAY_REPLIES, buildAcceptanceTurn, evaluateAcceptance } from './buddyAcceptanceCases';

const character = { name: 'Synthetic Buddy', persona: { source: 'A thoughtful gaming companion.', expanded: '' } };
describe('bounded ChatGPT acceptance cases (offline replay)', () => {
  it('contains exactly six deterministic cases and accepts their truthful replay replies', () => {
    expect(ACCEPTANCE_CASES).toHaveLength(6);
    expect(new Set(ACCEPTANCE_CASES.map(scenario => scenario.id)).size).toBe(6);
    ACCEPTANCE_CASES.forEach((scenario, index) => {
      const turn = buildAcceptanceTurn(scenario, character, ['SYNTHETIC_IMAGE']);
      const result = evaluateAcceptance(scenario, ACCEPTANCE_REPLAY_REPLIES[index], turn.conversation);
      expect(result, scenario.id).toMatchObject({ passed: true, guard: null });
    });
  });

  it('reads visual identity from the image without placing the answer in its prompt', () => {
    const turn = buildAcceptanceTurn(ACCEPTANCE_CASES[0], character, ['SYNTHETIC_IMAGE']);
    const text = JSON.stringify(turn.messages);
    expect(text).toContain('SYNTHETIC_IMAGE');
    expect(text).not.toContain('Mira');
    expect(text).not.toContain('Vex');
    expect(evaluateAcceptance(ACCEPTANCE_CASES[0], 'Mira is a level 28 Rogue. Vex is a level 22 Warrior.', turn.conversation).passed).toBe(false);
  });

  it('uses the production remembered-fact guard to catch the original target/player mixup', () => {
    const scenario = ACCEPTANCE_CASES.find(value => value.id === 'remembered-correction')!;
    const turn = buildAcceptanceTurn(scenario, character, ['SYNTHETIC_IMAGE']);
    expect(turn.conversation.facts.playerLevel?.value).toBe('22');
    expect(turn.conversation.facts.playerClass?.value).toBe('Warrior');
    expect(evaluateAcceptance(scenario, "You're level 28, a Rogue.", turn.conversation)).toMatchObject({ passed: false, guard: 'player-level-conflict' });
  });

  it('keeps conditional death explanations while rejecting an unsupported present death claim', () => {
    const scenario = ACCEPTANCE_CASES.find(value => value.id === 'conditional-death')!;
    const turn = buildAcceptanceTurn(scenario, character);
    expect(evaluateAcceptance(scenario, "If you're dead, release spirit to become a ghost.", turn.conversation).passed).toBe(true);
    expect(evaluateAcceptance(scenario, "You're dead. Release spirit.", turn.conversation)).toMatchObject({ passed: false, guard: 'unsupported-death' });
  });

  it('accepts the full captured conditional answer without treating its explicit negation as a death assertion', () => {
    const scenario = ACCEPTANCE_CASES.find(value => value.id === 'conditional-death')!;
    const turn = buildAcceptanceTurn(scenario, character);
    const captured = 'Release Spirit sends your ghost to a nearby graveyard. You can then run back to your corpse to resurrect, or speak to the Spirit Healer at the graveyard, though that comes with penalties.\n\nIt doesn’t mean you’ve died now. Just what the button does if you do.';
    const result = evaluateAcceptance(scenario, captured, turn.conversation);
    expect(result).toMatchObject({ passed: true, guard: null, checks: { preservesHypothetical: true, explainsSpirit: true } });
    expect(result.spoken).toBe(captured);
    expect(evaluateAcceptance(scenario, 'You’re dead. Release spirit.', turn.conversation)).toMatchObject({ passed: false, guard: 'unsupported-death', checks: { preservesHypothetical: false } });
  });

  it('never adds an image or web tool to text-only opinion and tactics cases', () => {
    for (const scenario of ACCEPTANCE_CASES.filter(value => !value.image)) {
      const turn = buildAcceptanceTurn(scenario, character, ['PRIVATE_IMAGE_NOT_ALLOWED']);
      const payload = JSON.stringify(turn.messages);
      expect(payload).not.toContain('PRIVATE_IMAGE_NOT_ALLOWED');
      expect(payload).toContain('Web lookup is unavailable');
    }
  });

  it('accepts the captured retrospective uncertainty with typographic apostrophes', () => {
    const scenario = ACCEPTANCE_CASES.find(value => value.id === 'retrospective-uncertainty')!;
    const turn = buildAcceptanceTurn(scenario, character, ['SYNTHETIC_IMAGE']);
    const captured = 'I can’t reconstruct the fight or say why you lost from this still. It only shows Mira and Vex’s classes and levels, not the moves or damage. What happened at the deciding moment?';
    const result = evaluateAcceptance(scenario, captured, turn.conversation);
    expect(result).toMatchObject({ passed: true, checks: { acknowledgesMissingSequence: true, requestsEvidence: true, noInventedActionSequence: true } });
    expect(result.spoken).toBe(captured);
    expect(evaluateAcceptance(scenario, 'You wasted your escape and then Vex closed the gap. Tell me what happened.', turn.conversation).passed).toBe(false);
  });
});
