import { cliAgents } from '../../shared/acp-agents';
import type { Provider, ProviderContext } from './types';
import { ClaudeProvider } from './claude';
import { CodexProvider } from './codex';
import { OpenCodeProvider } from './opencode';
import { OpenRouterProvider } from './openrouter';
import { DemoProvider } from './demo';

/** The Demo agent exists in development only (the Vite dev server sets SABLE_DEMO=1); builds never offer it. */
export const demoEnabled = () => process.env.SABLE_DEMO === '1';

export function defaultProviders(): ((ctx: ProviderContext) => Provider)[] {
  const list: ((ctx: ProviderContext) => Provider)[] = [(ctx) => new ClaudeProvider(ctx), (ctx) => new CodexProvider(ctx), (ctx) => new OpenRouterProvider(ctx), (ctx) => new OpenCodeProvider(ctx)];
  for (const id of cliAgents) list.push(ctx => new OpenCodeProvider(ctx, id));
  if (demoEnabled()) list.push((ctx) => new DemoProvider(ctx));
  return list;
}
