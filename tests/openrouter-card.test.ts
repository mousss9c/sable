/** The OpenRouter entry in Settings › Accounts: visible, connected state, action, and the install command when OpenCode is missing. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useStore } from '../src/state/store';
import { OpenRouterConnect } from '../src/features/connect/OpenRouterConnect';
import type { ProviderInfo } from '@shared/protocol';

vi.mock('@/lib/bridge', () => ({ bridge: { call: vi.fn(async () => ({ started: true })), on: vi.fn(), onStatus: vi.fn() } }));
vi.mock('@/lib/useNow', () => ({ useNow: () => Date.now() }));
vi.mock('@/state/store', async (original) => {
  const store = await original<typeof import('../src/state/store')>();
  return { ...store, useStore: Object.assign((select: (s: import('../src/state/store').Store) => unknown) => select(store.useStore.getState()), store.useStore) };
});

const opencode = (patch: Partial<ProviderInfo> = {}): ProviderInfo => ({
  id: 'opencode', name: 'OpenCode', installed: true,
  auth: { loggedIn: true, method: 'free', plan: 'Free models', connections: [] },
  ...patch,
});
afterEach(() => useStore.setState({ providers: {}, auth: {} }));

const card = () => renderToStaticMarkup(createElement(OpenRouterConnect));

describe('OpenRouter entry in Accounts', () => {
  it('is a visible entry with the install command when OpenCode is missing', () => {
    useStore.setState({ providers: { opencode: opencode({ installed: false, auth: { loggedIn: false }, problem: 'Not found' }) } });
    const html = card();
    expect(html).toContain('OpenRouter');
    expect(html).toContain('OpenCode is not installed on this computer');
    expect(html).toContain('curl -fsSL https://opencode.ai/v2/install | bash');
    expect(html).toContain('Check again');
  });

  it('offers Connect with a not-connected state, and shows Connected once OpenCode lists OpenRouter', () => {
    useStore.setState({ providers: { opencode: opencode() } });
    let html = card();
    expect(html).toContain('Not connected');
    expect(html).toContain('Connect');
    expect(html).toContain('Check again');
    useStore.setState({ providers: { opencode: opencode({ auth: { loggedIn: true, method: 'account', plan: 'OpenCode', org: 'OpenCode', connections: ['OpenRouter'] } }) } });
    html = card();
    expect(html).toContain('Connected');
    expect(html).toContain('OpenCode has an OpenRouter credential');
    expect(html).toContain('Reconnect');
  });
});
