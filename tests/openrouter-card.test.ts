/** OpenRouter appears as its own provider card in Settings › Accounts, never through OpenCode. */
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useStore } from '../src/state/store';
import { ConnectCard } from '../src/features/connect/Connect';
import type { ProviderInfo } from '@shared/protocol';

vi.mock('@/lib/bridge', () => ({ bridge: { call: vi.fn(async () => ({ started: true })), on: vi.fn(), onStatus: vi.fn() } }));
vi.mock('@/lib/useNow', () => ({ useNow: () => Date.now() }));
vi.mock('@/state/store', async (original) => {
  const store = await original<typeof import('../src/state/store')>();
  return { ...store, useStore: Object.assign((select: (s: import('../src/state/store').Store) => unknown) => select(store.useStore.getState()), store.useStore) };
});
vi.mock('@/ui', async (original) => {
  const pass = ({ children }: { children: ReactNode }) => children;
  return { ...await original<object>(), Menu: pass, MenuContent: pass, MenuTrigger: () => null, MenuSep: () => null, MenuItem: () => null };
});

const openrouter = (patch: Partial<ProviderInfo> = {}): ProviderInfo => ({
  id: 'openrouter', name: 'OpenRouter', installed: true,
  auth: { loggedIn: false, method: 'openrouter' },
  ...patch,
});
afterEach(() => useStore.setState({ providers: {} }));

const card = () => renderToStaticMarkup(createElement(ConnectCard, { provider: 'openrouter' }));

describe('OpenRouter entry in Accounts', () => {
  it('shows its own card with the Codex engine install command, without OpenCode', () => {
    useStore.setState({ providers: { openrouter: openrouter({ installed: false, auth: { loggedIn: false }, problem: 'Codex CLI is not installed' }) } });
    const html = card();
    expect(html).toContain('OpenRouter');
    expect(html).toContain('npm install -g @openai/codex');
    expect(html).not.toContain('OpenCode');
    expect(html).not.toContain('opencode.ai');
    expect(html).toContain('Check again');
  });

  it('offers Sign in when signed out, and says how it signs in when connected', () => {
    useStore.setState({ providers: { openrouter: openrouter() } });
    let html = card();
    expect(html).toContain('Not signed in');
    expect(html).toContain('Sign in');
    expect(html).not.toContain('Add account');
    expect(html).toContain('OpenRouter uses its own OAuth sign-in');
    expect(html).not.toContain('via OpenCode');

    useStore.setState({ providers: { openrouter: openrouter({ auth: { loggedIn: true, method: 'openrouter' } }) } });
    html = card();
    expect(html).toContain('Signed in');
    expect(html).toContain('Sign out');
    expect(html).not.toContain('Add account');
  });
});
