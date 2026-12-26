/** Usage of the added providers: only real reported data, else Non communiqué. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { LimitsReport, SessionMeta } from '@shared/protocol';
import { markName, menuUsage, NO_USAGE, OTHER_PROVIDERS as OTHER_PROVIDERS_LIST, realLimits, sessionTokens, usageLine } from '../src/features/usage/providers';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const now = 1_800_000_000_000;
const report = (limits: LimitsReport['limits']): LimitsReport => ({ provider: 'opencode', accountId: 'default', limits, readAt: now, history: {}, pace: {} });
const session = (provider: SessionMeta['provider'], model: string, input: number, output: number): SessionMeta => ({
  id: `${provider}-${model}`, provider, cwd: '/w', title: 't', titleSource: 'auto', model, mode: 'default', status: 'idle',
  createdAt: 1, updatedAt: 2, usage: { inputTokens: input, outputTokens: output, turns: 1 },
});

describe('provider usage rows', () => {
  it('keeps OpenRouter as its own provider, outside the other added providers list', () => {
    expect(markName('openrouter')).toBe('OpenRouter');
    expect(OTHER_PROVIDERS_LIST).not.toContain('openrouter');
    expect(markName('opencode')).toBe('OpenCode');
    expect(markName('antigravity')).toBe('Antigravity');
  });

  it('says Non communiqué when the tool reports no limits, balance or tokens', () => {
    for (const p of ['antigravity', 'grok', 'mistral', 'opencode', 'openrouter'] as const) {
      expect(usageLine(p, undefined, 0, now)).toBe(NO_USAGE);
      expect(menuUsage(p, undefined, now)).toBe(NO_USAGE);
      expect(menuUsage(p, undefined, now, 0)).toBe(NO_USAGE);
    }
  });

  it('shows OpenCode Go limits only when the CLI actually reported them', () => {
    const r = report([{ id: 'go-rolling', label: '5-hour limit', percent: 12, windowMins: 300 }, { id: 'go-weekly', label: 'Weekly', percent: 40, windowMins: 10_080 }]);
    expect(realLimits('opencode', r)).toHaveLength(2);
    expect(realLimits('grok', r)).toEqual([]);
    expect(usageLine('opencode', r, 0, now)).toBe('5-hour 12% · Weekly 40%');
    expect(menuUsage('opencode', r, now)).toBe('5-hour 12% · Weekly 40%');
    expect(menuUsage('grok', undefined, now, 1500)).toBe('1.5k tokens');
    expect(usageLine('openrouter', r, 0, now)).toBe(NO_USAGE);
  });

  it('adds real tokens recorded by Sable sessions, never invented numbers', () => {
    const sessions = {
      a: session('grok', 'grok-4', 1000, 500),
      b: session('opencode', 'openai/x', 100, 20),
      c: session('opencode', 'openrouter/x', 999, 1),
      d: session('antigravity', 'antigravity-model', 10, 5),
      e: session('openrouter', 'openai/gpt-6', 300, 100),
    };
    expect(sessionTokens(sessions, 'grok')).toBe(1500);
    expect(sessionTokens(sessions, 'opencode')).toBe(1120);
    expect(sessionTokens(sessions, 'openrouter')).toBe(400);
    expect(usageLine('grok', undefined, 1500, now)).toBe('1.5k tokens in Sable sessions');
    expect(usageLine('grok', undefined, 0, now)).toBe(NO_USAGE);
  });

  it('is wired into the Usage page and the bottom-left account menu', () => {
    expect(read('src/features/usage/Usage.tsx')).toContain('<OtherProvidersUsage />');
    expect(read('src/features/usage/OtherProviders.tsx')).toContain('OTHER_PROVIDERS');
    expect(read('src/features/accounts/Switcher.tsx')).toContain('<OtherAccountsRows');
    expect(read('src/features/accounts/Switcher.tsx')).toContain('menuUsage');
  });
});
