import type { LimitsReport, RateLimit, SessionMeta } from '@shared/protocol';
import { PROVIDER_NAME } from '@/art/Logo';
import type { MarkProviderId } from '@shared/provider-marks';
import { compact } from './aggregate';
import { usedPercent } from './words';

/** Providers whose usage is shown outside the plan-limit table. */
export const OTHER_PROVIDERS: MarkProviderId[] = ['antigravity', 'grok', 'mistral', 'opencode', 'openrouter'];

export const NO_USAGE = 'Non communiqué';

export function markName(provider: MarkProviderId): string {
  return provider === 'openrouter' ? 'OpenRouter' : (PROVIDER_NAME[provider] ?? provider);
}

/** Real tokens Sable recorded from the agent's own turn usage (never estimated). */
export function sessionTokens(sessions: Record<string, SessionMeta>, provider: MarkProviderId): number {
  let total = 0;
  for (const s of Object.values(sessions)) {
    // OpenRouter is a route inside OpenCode: Sable's session total is kept under OpenCode so a
    // session that switched models is never attributed to OpenRouter by guesswork.
    if (provider === 'openrouter') continue;
    if (provider === 'opencode' && s.provider !== 'opencode') continue;
    if (provider !== 'opencode' && s.provider !== provider) continue;
    total += (s.usage?.inputTokens ?? 0) + (s.usage?.outputTokens ?? 0);
  }
  return total;
}

/** The real limit rows a service reported (OpenCode Go), when any. */
export function realLimits(provider: MarkProviderId, report: LimitsReport | undefined): RateLimit[] {
  if (provider !== 'opencode') return [];
  return report?.limits?.length ? report.limits : [];
}

/** One line for a provider row: its real limits/credits/tokens, or Non communiqué when nothing is available. */
export function usageLine(provider: MarkProviderId, report: LimitsReport | undefined, tokens: number, now: number, compactLimits = false): string {
  const parts: string[] = [];
  const limits = realLimits(provider, report);
  if (limits.length) {
    const rows = limits.map((l) => `${l.label.replace(/\s+limit$/i, '')} ${usedPercent(l, now)}%`);
    parts.push(compactLimits ? rows.slice(0, 2).join(' · ') : rows.join(' · '));
  }
  const ex = report?.extra;
  if (ex?.balance !== undefined && ex.balance > 0) parts.push(`${(ex.balance / 100).toLocaleString('en-US', { style: 'currency', currency: ex.currency || 'USD' })} left`);
  const cr = report?.credits;
  if (cr?.balance) parts.push(`${cr.balance} credits`);
  if (tokens > 0) parts.push(compactLimits ? `${compact(tokens)} tokens` : `${compact(tokens)} tokens in Sable sessions`);
  return parts.length ? parts.join(' · ') : NO_USAGE;
}

export function providerHelp(provider: MarkProviderId, installed: boolean, report: LimitsReport | undefined, tokens: number): string {
  if (!installed) return 'Not installed on this computer';
  if (provider === 'openrouter') return 'Via OpenCode. Sable does not read OpenRouter balances.';
  if (provider === 'opencode' && realLimits(provider, report).length) return 'OpenCode Go limits reported by the CLI';
  if (tokens > 0) return 'Tokens recorded by Sable from the agent’s own turn usage';
  return 'The tool reports no limits, balance or token usage to Sable';
}


/** The short usage word for the bottom-left account menu row: real limits first, else real tokens, else Non communiqué. */
export function menuUsage(provider: MarkProviderId, report: LimitsReport | undefined, now: number, tokens = 0): string {
  const limits = realLimits(provider, report);
  if (limits.length) return limits.slice(0, 2).map((l) => `${l.label.replace(/\s+limit$/i, '')} ${usedPercent(l, now)}%`).join(' · ');
  const ex = report?.extra;
  if (ex?.balance !== undefined && ex.balance > 0) return `${(ex.balance / 100).toLocaleString('en-US', { style: 'currency', currency: ex.currency || 'USD' })} left`;
  const cr = report?.credits;
  if (cr?.balance) return `${cr.balance} credits`;
  return tokens > 0 ? `${compact(tokens)} tokens` : NO_USAGE;
}
