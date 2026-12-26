import type { ProviderId } from './protocol';

/** Marks Sable can draw: every agent, plus OpenRouter when OpenCode runs one of its models. */
export type MarkProviderId = ProviderId | 'openrouter';

/**
 * Requested provider mark hues. OpenCode keeps its inherited mark and warm sand name; Antigravity
 * shares Gemini's mauve; Claude, Codex and Demo keep their existing marks.
 */
export const PROVIDER_MARK_COLORS = {
  claude: '#d97757',
  gemini: '#6F3B63',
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
