/** OpenRouter: official OAuth PKCE, encrypted key, isolated Codex engine, models and API limits. No real network or server. */
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OpenRouterProvider } from '../server/providers/openrouter';
import { buildAuthorizationUrl, callbackOutcome, createPkce, exchangeAuthorizationCode, parsePastedCode } from '../server/openrouter/oauth';
import { clearOpenRouterCredential, OPENROUTER_VAULT_UNAVAILABLE, openRouterCredentialStatus, openRouterVaultAvailable, readOpenRouterKey, setOpenRouterVault, storeOpenRouterCredential } from '../server/openrouter/vault';
import { fetchOpenRouterCredits, fetchOpenRouterKey, mapOpenRouterLimits, mapOpenRouterModels } from '../server/openrouter/api';
import { ensureOpenRouterCodexConfig, openRouterCodexConfig } from '../server/openrouter/codex-config';
import { openRouterCodexHome, openRouterStoreFile } from '../server/openrouter/paths';
import type { BridgeEvent, ProviderInfo } from '../shared/protocol';

const temps: string[] = [];
const providers: OpenRouterProvider[] = [];
const SECRET = 'test-only-openrouter-key-not-a-real-credential';
const fakeVault = {
  available: () => true,
  encrypt: (plain: string) => Buffer.from(`sealed:${[...plain].reverse().join('')}`).toString('base64'),
  decrypt: (cipher: string) => {
    const raw = Buffer.from(cipher, 'base64').toString('utf8');
    if (!raw.startsWith('sealed:')) throw new Error('bad cipher');
    return [...raw.slice(7)].reverse().join('');
  },
};
const temp = () => { const d = mkdtempSync(path.join(tmpdir(), 'sable-openrouter-')); temps.push(d); return d; };
const restoreVault = { ...fakeVault };
afterEach(async () => {
  setOpenRouterVault(restoreVault);
  for (const p of providers.splice(0)) await p.dispose().catch(() => {});
  for (const d of temps.splice(0)) rmSync(d, { recursive: true, force: true });
});

function fakeFetch(routes: Record<string, { status?: number; body: unknown }>) {
  const calls: { url: string; method?: string; headers?: Record<string, string>; body?: string }[] = [];
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const body = typeof init?.body === 'string' ? init.body : undefined;
    calls.push({ url, method: init?.method, headers, body });
    const route = Object.entries(routes).find(([suffix]) => url.endsWith(suffix));
    if (!route) throw new Error(`Unexpected fetch ${url}`);
    const { status = 200, body: payload } = route[1];
    return new Response(JSON.stringify(payload), { status, headers: { 'content-type': 'application/json' } });
  }) as unknown as typeof fetch;
  return { fetchImpl: fn, calls };
}

describe('OpenRouter OAuth PKCE', () => {
  it('matches the RFC 7636 S256 vector and keeps the verifier out of the authorization URL', () => {
    const { verifier, challenge } = createPkce('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk');
    expect(challenge).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
    expect(createHash('sha256').update(verifier).digest('base64url')).toBe(challenge);
    const url = new URL(buildAuthorizationUrl({ callbackUrl: 'http://localhost:41234/callback', challenge, state: 'state-1', keyLabel: 'Sable' }));
    expect(url.origin + url.pathname).toBe('https://openrouter.ai/auth');
    expect(url.searchParams.get('callback_url')).toBe('http://localhost:41234/callback');
    expect(url.searchParams.get('code_challenge')).toBe(challenge);
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('state')).toBe('state-1');
    expect(url.searchParams.get('key_label')).toBe('Sable');
    expect(url.href).not.toContain(verifier);
  });

  it('accepts only the matching state and extracts the one-time code', () => {
    const ok = callbackOutcome('/callback?code=abc123&state=expected', 'expected');
    expect(ok).toEqual({ kind: 'code', code: 'abc123' });
    expect(callbackOutcome('/callback?code=abc123&state=other', 'expected')).toEqual({ kind: 'ignore' });
    expect(callbackOutcome('/other?code=abc123&state=expected', 'expected')).toEqual({ kind: 'ignore' });
    expect(callbackOutcome('/callback?error=access_denied&state=expected', 'expected')).toEqual({ kind: 'error', message: 'OpenRouter access was denied' });
    expect(parsePastedCode('http://localhost:4000/callback?code=xyz&state=s', 's')).toBe('xyz');
    expect(parsePastedCode('  xyz  ')).toBe('xyz');
    expect(() => parsePastedCode('http://localhost:4000/callback?code=xyz&state=wrong', 's')).toThrow(/another attempt/);
  });

  it('exchanges the code at the official endpoint with PKCE fields and returns the key', async () => {
    const { fetchImpl, calls } = fakeFetch({ '/api/v1/auth/keys': { body: { key: SECRET, user_id: 'user_123' } } });
    const result = await exchangeAuthorizationCode({ code: 'code-1', verifier: 'verifier-1', fetchImpl });
    expect(result).toEqual({ key: SECRET, userId: 'user_123' });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      url: 'https://openrouter.ai/api/v1/auth/keys',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    expect(JSON.parse(calls[0].body!)).toEqual({ code: 'code-1', code_verifier: 'verifier-1', code_challenge_method: 'S256' });
  });

  it('does not leak a rejected key in the error', async () => {
    const { fetchImpl } = fakeFetch({ '/api/v1/auth/keys': { status: 400, body: { error: { message: `bad key ${SECRET}` } } } });
    await expect(exchangeAuthorizationCode({ code: 'c', verifier: 'v', fetchImpl })).rejects.toThrow(/HTTP 400/);
    try {
      await exchangeAuthorizationCode({ code: 'c', verifier: 'v', fetchImpl });
    } catch (err) {
      expect(String(err)).not.toContain(SECRET);
    }
  });
});

describe('OpenRouter encrypted key storage', () => {
  it('stores only system-keychain ciphertext on disk and never the key', () => {
    const home = temp();
    setOpenRouterVault(fakeVault);
    storeOpenRouterCredential(home, SECRET, 'user_123');
    const raw = readFileSync(openRouterStoreFile(home), 'utf8');
    expect(raw).not.toContain(SECRET);
    expect(raw).not.toContain(Buffer.from(SECRET).toString('base64'));
    expect(JSON.parse(raw).ciphertext).toBeTruthy();
    expect(openRouterCredentialStatus(home)).toMatchObject({ connected: true, userId: 'user_123' });
    expect(readOpenRouterKey(home)).toBe(SECRET);
    clearOpenRouterCredential(home);
    expect(existsSync(openRouterStoreFile(home))).toBe(false);
    expect(readOpenRouterKey(home)).toBeNull();
  });

  it('refuses to save when the system keychain is unavailable', () => {
    const home = temp();
    setOpenRouterVault(undefined);
    expect(openRouterVaultAvailable()).toBe(false);
    expect(() => storeOpenRouterCredential(home, SECRET)).toThrow(OPENROUTER_VAULT_UNAVAILABLE);
    expect(existsSync(openRouterStoreFile(home))).toBe(false);
  });
});

describe('OpenRouter API data and engine config', () => {
  it('maps real models and marks the router slug as default', () => {
    const models = mapOpenRouterModels([
      { id: 'openai/gpt-6', name: 'OpenAI: GPT-6', supported_parameters: ['reasoning_effort'] },
      { id: 'openrouter/auto', name: 'Auto Router' },
      { id: 'some/batch:batch', name: 'Batch' },
    ].map((m) => ({ ...m, architecture: { output_modalities: ['text'] } })) as never);
    expect(models.map((m) => m.id)).toEqual(['openai/gpt-6', 'openrouter/auto']);
    expect(models[1].isDefault).toBe(true);
    expect(models[0].efforts).toEqual(['low', 'medium', 'high']);
  });

  it('maps account credits and per-key spend without inventing a cap', () => {
    const credits = mapOpenRouterLimits({ usage: 2 }, { total_credits: 100, total_usage: 25.75 });
    expect(credits.limits).toEqual([{ id: 'openrouter:credits', label: 'Credits used', percent: 26 }]);
    expect(credits.meta.extra).toEqual({ enabled: true, used: 2575, limit: 10000, currency: 'USD', balance: 7425 });

    const keyCap = mapOpenRouterLimits({ usage: 4, limit: 10, limit_remaining: 6, effective_budget: { resets_at: '2027-01-01T00:00:00Z' } }, undefined);
    expect(keyCap.limits).toEqual([{ id: 'openrouter:key', label: 'Key limit', percent: 40, resetsAt: Date.parse('2027-01-01T00:00:00Z') }]);
    expect(keyCap.meta.extra).toMatchObject({ used: 400, limit: 1000, balance: 600 });

    const usageOnly = mapOpenRouterLimits({ usage: 3.5 }, undefined);
    expect(usageOnly.limits).toEqual([]);
    expect(usageOnly.meta).toEqual({ planLimits: false, extra: { enabled: true, used: 350, currency: 'USD' } });
  });

  it('uses the official API endpoints with a bearer key and tolerates credits 403', async () => {
    const { fetchImpl, calls } = fakeFetch({
      '/api/v1/key': { body: { data: { label: 'Sable', usage: 1.5 } } },
      '/api/v1/credits': { status: 403, body: { error: { message: 'forbidden' } } },
    });
    expect(await fetchOpenRouterKey('secret', fetchImpl)).toMatchObject({ usage: 1.5 });
    expect(await fetchOpenRouterCredits('secret', fetchImpl)).toBeNull();
    expect(calls.every((c) => c.headers?.Authorization === 'Bearer secret')).toBe(true);
    expect(calls.map((c) => c.url)).toEqual(['https://openrouter.ai/api/v1/key', 'https://openrouter.ai/api/v1/credits']);
  });

  it('writes an isolated Codex config with an env echo, never a key', () => {
    const home = temp();
    const config = openRouterCodexConfig('linux');
    expect(config).toContain('model_provider = "openrouter"');
    expect(config).toContain('base_url = "https://openrouter.ai/api/v1"');
    expect(config).toContain('command = "sh"');
    expect(config).toContain('echo $OPENROUTER_API_KEY');
    expect(config).not.toContain(SECRET);
    const file = ensureOpenRouterCodexConfig(openRouterCodexHome(home), 'linux');
    expect(readFileSync(file, 'utf8')).toBe(config);
    expect(openRouterCodexConfig('win32')).toContain('powershell');
    expect(openRouterCodexConfig('win32')).toContain('$env:OPENROUTER_API_KEY');
  });
});

describe('OpenRouterProvider with a fake OAuth callback and fake API', () => {
  it('signs in, stores the key encrypted, exposes models and balance, then signs out', async () => {
    const home = temp();
    setOpenRouterVault(fakeVault);
    let resolveCode!: (code: string) => void;
    let closed = 0;
    const codePromise = new Promise<string>((resolve) => { resolveCode = resolve; });
    const events: BridgeEvent[] = [];
    const api = fakeFetch({
      '/api/v1/auth/keys': { body: { key: SECRET, user_id: 'user_123' } },
      '/api/v1/key': { body: { data: { label: 'Sable', usage: 25.75, limit: 100, limit_remaining: 74.25 } } },
      '/api/v1/credits': { body: { data: { total_credits: 100, total_usage: 25.75 } } },
      '/api/v1/models': { body: { data: [{ id: 'openrouter/auto', name: 'Auto Router' }, { id: 'openai/gpt-6', name: 'OpenAI: GPT-6' }] } },
    });
    const provider = new OpenRouterProvider(
      { home, log() {}, emit: (e) => events.push(e) },
      undefined,
      {
        fetchImpl: api.fetchImpl,
        listen: async (state) => {
          expect(state).toBeTruthy();
          return { redirectUri: 'http://localhost:43123/callback', code: codePromise, close: async () => { closed++; } };
        },
      },
    );
    providers.push(provider);
    vi.spyOn(provider as unknown as { version: (f: boolean) => Promise<{ installed: boolean; version?: string }> }, 'version').mockResolvedValue({ installed: true, version: '0.3.28' });

    const before = await provider.info();
    expect(before).toMatchObject({ id: 'openrouter', name: 'OpenRouter', installed: true, auth: { loggedIn: false } });

    const login = provider.login();
    await vi.waitFor(() => expect(events.some((e) => e.type === 'auth.progress' && e.state === 'url')).toBe(true));
    const progress = events.find((e) => e.type === 'auth.progress' && e.state === 'url') as Extract<BridgeEvent, { type: 'auth.progress' }>;
    expect(progress.provider).toBe('openrouter');
    expect(progress.url).toContain('https://openrouter.ai/auth?');
    expect(progress.url).toContain('code_challenge_method=S256');
    resolveCode('code-from-browser');
    await login;
    expect(closed).toBeGreaterThanOrEqual(1);

    const raw = readFileSync(openRouterStoreFile(home), 'utf8');
    expect(raw).not.toContain(SECRET);
    expect(readOpenRouterKey(home)).toBe(SECRET);
    const config = readFileSync(path.join(openRouterCodexHome(home), 'config.toml'), 'utf8');
    expect(config).not.toContain(SECRET);
    const env = (provider as unknown as { envForProcess(): Record<string, string> | undefined }).envForProcess();
    expect(env).toMatchObject({ CODEX_HOME: openRouterCodexHome(home), OPENROUTER_API_KEY: SECRET });

    expect(await provider.info()).toMatchObject({ installed: true, auth: { loggedIn: true, method: 'openrouter' } });
    const caps = await provider.caps();
    expect(caps.models.map((m) => m.id)).toEqual(['openrouter/auto', 'openai/gpt-6']);
    expect(caps.models[0].isDefault).toBe(true);

    const limits = await provider.limits();
    expect(limits).toEqual([{ id: 'openrouter:credits', label: 'Credits used', percent: 26 }]);
    expect(events.some((e) => e.type === 'limits.updated' && e.provider === 'openrouter' && e.meta?.extra?.balance === 7425)).toBe(true);

    const logout = await provider.logout();
    expect(logout).toBeUndefined();
    expect(existsSync(openRouterStoreFile(home))).toBe(false);
    expect(readOpenRouterKey(home)).toBeNull();
    expect(await provider.info()).toMatchObject({ auth: { loggedIn: false } });
    expect((provider as unknown as { envForProcess(): Record<string, string> | undefined }).envForProcess()).toEqual({ CODEX_HOME: openRouterCodexHome(home) });
  });

  it('reports not installed when the Codex engine is missing', async () => {
    const home = temp();
    const provider = new OpenRouterProvider({ home, log() {}, emit() {} });
    providers.push(provider);
    vi.spyOn(provider as unknown as { version: (f: boolean) => Promise<{ installed: boolean; problem?: string }> }, 'version').mockResolvedValue({ installed: false, problem: 'Codex CLI is not installed' });
    const info: ProviderInfo = await provider.info();
    expect(info).toMatchObject({ id: 'openrouter', installed: false, auth: { loggedIn: false }, problem: 'Codex CLI is not installed' });
  });
});
