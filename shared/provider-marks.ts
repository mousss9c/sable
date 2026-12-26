import type { AuthState, ProviderId } from './protocol';

/** Marks Sable can draw: every agent, plus OpenRouter when OpenCode runs one of its models. */
export type MarkProviderId = ProviderId | 'openrouter';

/**
 * Requested provider mark hues. OpenCode keeps its inherited ink mark and plain name; Antigravity
 * uses the requested mauve; Claude, Codex and Demo keep their existing marks.
 */
export const PROVIDER_MARK_COLORS = {
  claude: '#d97757',
  antigravity: '#6F3B63',
  grok: '#7C7C82',
  mistral: '#FB510E',
  openrouter: '#C9FF01',
} as const;

/** Hues of the animated field when each of the added providers is chosen (Claude and Codex unchanged). */
export const PROVIDER_BACKDROP_COLORS = {
  opencode: '#D9C3A0',
  antigravity: '#6F3B63',
  grok: '#7C7C82',
  mistral: '#FB510E',
  openrouter: '#C9FF01',
} as const;

export function isOpenRouterModel(provider: ProviderId, model?: { id?: string; group?: string } | null): boolean {
  return provider === 'opencode' && !!model && (model.group === 'OpenRouter' || !!model.id?.startsWith('openrouter/'));
}

/** The mark a model row shows: OpenRouter's own when OpenCode routes to it, its agent's otherwise. */
export function markProviderFor(provider: ProviderId, model?: { id?: string; group?: string } | null): MarkProviderId {
  return isOpenRouterModel(provider, model) ? 'openrouter' : provider;
}

/** Whether OpenCode's auth list names OpenRouter (stored credential, environment variable or account label). */
export function openRouterConnected(auth?: AuthState | null): boolean {
  if (!auth) return false;
  return [...(auth.connections ?? []), auth.org ?? '', auth.plan ?? ''].some((v) => /openrouter/i.test(v));
}
