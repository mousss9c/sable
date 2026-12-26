/** Check again never fails silently: checking, then found, absent or error, in the card's own words. */
import { describe, expect, it } from 'vitest';
import type { ProviderInfo } from '@shared/protocol';
import { agentStateWord, checkOutcome, checkWord } from '../src/features/connect/check';

const info = (installed: boolean): ProviderInfo => ({ id: 'grok', name: 'Grok Build', installed, auth: { loggedIn: false } });

describe('Check again states', () => {
  it('maps a found CLI to found', () => {
    expect(checkOutcome({ ok: true, info: info(true) })).toEqual({ phase: 'found' });
    expect(checkWord('found')).toBe('Found');
  });

  it('maps a missing CLI to absent, never to an error', () => {
    expect(checkOutcome({ ok: true, info: info(false) })).toEqual({ phase: 'absent' });
    expect(checkWord('absent')).toBe('Not found');
  });

  it('maps a refused or unanswered check to error, with the reason when there is one', () => {
    expect(checkOutcome({ ok: false, error: 'CLI could not be queried' })).toEqual({ phase: 'error', detail: 'CLI could not be queried' });
    expect(checkOutcome(undefined)).toEqual({ phase: 'error', detail: 'No answer' });
    expect(checkWord('error')).toBe('Could not check');
  });

  it('shows an in-progress state and every result under a provider card', () => {
    expect(checkWord('checking')).toBe('Checking');
    expect(agentStateWord('loading', 'idle')).toBe('Looking for it on this computer');
    expect(agentStateWord('missing', 'checking')).toBe('Checking for it on this computer');
    expect(agentStateWord('missing', 'found')).toBe('Found on this computer');
    expect(agentStateWord('missing', 'absent')).toBe('Not found on this computer');
    expect(agentStateWord('missing', 'error')).toBe('Could not check for it');
  });
});
