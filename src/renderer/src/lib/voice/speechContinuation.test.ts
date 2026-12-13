import { describe, expect, it } from 'vitest';
import { createSpeechContinuation, type SpeechContinuationScope } from './speechContinuation';

const first = 'do you think I should use what spell should I use to';
const second = 'to slow him down and playing on the red-red of the Leech King.';
function scope(): SpeechContinuationScope {
  return { call: 1, characterId: 'buddy', capture: {}, profile: 'generic' };
}

describe('unspoken speech continuation', () => {
  it('submits immediately and joins the exact four-second split without inventing a version', () => {
    const carry = createSpeechContinuation(), context = scope();
    expect(carry.admit(first, context, 1000)).toBe(first);
    expect(carry.admit(second, context, 5000)).toBe(`${first} slow him down and playing on the red-red of the Leech King.`);
  });

  it.each(['How are you doing?', 'What weapon is that?', 'Tell me a joke.', 'Anyway, how is your day?', 'Thanks for the help.', "That's funny.", 'I like this game.'])('keeps an independent next utterance separate: %s', next => {
    const carry = createSpeechContinuation(), context = scope();
    carry.admit(first, context, 1000);
    expect(carry.admit(next, context, 5000)).toBe(next);
    expect(carry.admit(second, context, 6000)).toBe(second);
  });

  it('does not carry completed questions', () => {
    const carry = createSpeechContinuation(), context = scope();
    carry.admit('Which spell should I use?', context, 1000);
    expect(carry.admit(second, context, 5000)).toBe(second);
    carry.admit('Who are you playing with?', context, 6000);
    expect(carry.admit('my brother', context, 6500)).toBe('my brother');
  });

  it.each(['call', 'characterId', 'capture', 'profile'] as const)('rejects carry after %s changes', key => {
    const carry = createSpeechContinuation(), context = scope();
    carry.admit(first, context, 1000);
    const changed = { ...context, [key]: key === 'capture' ? {} : key === 'call' ? 2 : 'other' };
    expect(carry.admit(second, changed, 5000)).toBe(second);
  });

  it('expires without an automatic dispatch and never drops the fresh fragment', () => {
    const carry = createSpeechContinuation(), context = scope();
    carry.admit(first, context, 1000);
    expect(carry.admit(second, context, 13_001)).toBe(second);
  });

  it('clears when the target becomes audible or a manual boundary occurs', () => {
    const carry = createSpeechContinuation(), context = scope();
    carry.admit(first, context, 1000);
    carry.answered('buddy');
    expect(carry.admit(second, context, 5000)).toBe(second);
    carry.admit(first, context, 6000);
    carry.clear();
    expect(carry.admit(second, context, 7000)).toBe(second);
  });

  it('bounds repeated incomplete fragments and combined text without truncating fresh speech', () => {
    const carry = createSpeechContinuation(), context = scope();
    carry.admit(first, context, 1000);
    expect(carry.admit('to try with', context, 2000)).toBe(`${first} try with`);
    expect(carry.admit('with a', context, 3000)).toBe(`${first} try with a`);
    expect(carry.admit('a slow spell', context, 4000)).toBe('a slow spell');
    carry.admit(first, context, 5000);
    const long = `to ${'spell '.repeat(600)}`;
    expect(carry.admit(long, context, 6000)).toBe(long);
  });
});
