/** OpenRouter connection: an OpenCode integration, detected from its own auth list, opened in a terminal. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../server/app';
import { OpenCodeProvider } from '../server/providers/opencode';
import { parseAuthList } from '../server/providers/opencode-map';
import { posixTerminalCommand, type ConsoleSpec } from '../server/util/console';
import { openRouterConnected } from '@shared/provider-marks';

const temps: string[] = [];
const apps: App[] = [];
afterEach(async () => {
  for (const app of apps.splice(0)) await app.dispose();
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true });
});
const temp = () => { const d = mkdtempSync(path.join(tmpdir(), 'sable-or-')); temps.push(d); return d; };

describe('OpenRouter connection detection', () => {
  it('recognises OpenRouter in the stored, environment or account rows of opencode auth list', () => {
    for (const out of [
      'OpenRouter  OPENROUTER_API_KEY  stored\n',
      'OpenRouter  OPENROUTER_API_KEY  environment\n',
      'OpenCode OpenRouter   Personal   stored\n',
    ]) {
      const auth = parseAuthList(out);
      expect(auth.loggedIn).toBe(true);
      expect(openRouterConnected(auth)).toBe(true);
    }
    expect(openRouterConnected(parseAuthList(''))).toBe(false);
    expect(openRouterConnected(parseAuthList('OpenAI   OPENAI_API_KEY   environment'))).toBe(false);
    expect(openRouterConnected(undefined)).toBe(false);
  });
});

describe('opening the OpenCode connection in a terminal', () => {
  it('builds an xterm command with the fixed OpenRouter integration, never a key', () => {
    const cmd = posixTerminalCommand(
      { title: 'OpenRouter connection (OpenCode)', bin: 'opencode', args: ['auth', 'login', 'openrouter'] },
      {},
      (bin) => bin === 'opencode' || bin === 'xterm',
    );
    expect(cmd).toEqual({ cmd: 'xterm', args: ['-T', 'OpenRouter connection (OpenCode)', '-e', 'opencode', 'auth', 'login', 'openrouter'] });
    expect(() => posixTerminalCommand({ title: 't', bin: 'opencode', args: [] }, {}, () => false)).toThrow(/not found/);
  });

  it('auth.login with target openrouter opens OpenCode\'s dialog and refreshes the connected state', async () => {
    const opened: { spec: ConsoleSpec; done: () => void }[] = [];
    const openConsole = (spec: ConsoleSpec) => {
      let done!: () => void;
      const closed = new Promise<void>((r) => (done = r));
      const row = { spec, done: () => done() };
      opened.push(row);
      return { closed, close: () => done() };
    };
    const home = temp();
    let connected = false;
    let provider!: OpenCodeProvider;
    const app = new App({
      home,
      providers: [(ctx) => {
        provider = new OpenCodeProvider(ctx);
        vi.spyOn(provider, 'info').mockImplementation(async () => ({
          id: 'opencode', name: 'OpenCode', installed: true,
          auth: { loggedIn: true, method: 'account', plan: 'OpenCode', org: 'OpenCode', connections: connected ? ['OpenRouter'] : [] },
        }));
        return provider;
      }],
      quiet: true,
      openConsole,
    });
    apps.push(app);
    const events: { type: string; [k: string]: unknown }[] = [];
    app.subscribe((e) => events.push(e as unknown as { type: string }));
    await app.call('app.hello', {});
    expect(await app.call('auth.login', { provider: 'opencode', target: 'openrouter' })).toEqual({ started: true });
    expect(opened).toHaveLength(1);
    expect(opened[0].spec).toMatchObject({
      title: 'OpenRouter connection (OpenCode)',
      bin: 'opencode',
      args: ['auth', 'login', 'openrouter'],
    });
    // The CLI updates its own credential store during the dialog; Sable only reads auth list afterwards.
    connected = true;
    opened[0].done();
    await vi.waitFor(() => expect(events.some((e) => e.type === 'auth.progress' && e.state === 'done')).toBe(true));
    await vi.waitFor(() => {
      const last = [...events].reverse().find((e) => e.type === 'provider.updated') as { provider?: { auth?: { connections?: string[] } } } | undefined;
      expect(openRouterConnected(last?.provider?.auth as never)).toBe(true);
    });
  });
});
