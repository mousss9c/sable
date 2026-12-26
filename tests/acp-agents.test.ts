// In-memory ACP peers only. No listener, subprocess, login, credential or model.
import { afterEach, expect, it, vi } from 'vitest';
import { CLI_AGENTS, cliAgents, type CliAgent } from '../shared/acp-agents';
import type { SessionMeta, UserItem } from '../shared/protocol';
import { SessionRuntime } from '../server/core/runtime';
import { AcpClient, acpCommand } from '../server/providers/opencode-acp';
import { OpenCodeProvider } from '../server/providers/opencode';
import { acpOptions, modelsOf } from '../server/providers/opencode-map';
import { cliPresent } from '../server/util/cli-present';
import { signedOut } from '../src/lib/sign-in';
import { visibleModels } from '../src/lib/models';
import { canUseAgent, isSignedIn } from '../src/features/connect/plan';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const commands = {
  grok: ['grok', 'agent', 'stdio'],
  antigravity: ['agy', 'acp'], mistral: ['vibe-acp'],
};

it.each(cliAgents)('detects %s without guessing sign-in or starting a CLI', async id => {
  const [file, ...args] = commands[id];
  const spec = CLI_AGENTS[id];
  expect(cliPresent(id, { platform: 'linux', env: { PATH: '/usr/bin:/home/me/.local/bin' }, exists: p => p === '/home/me/.local/bin/' + file })).toBe(true);
  expect(acpCommand(id, { [spec.env]: process.execPath })).toMatchObject({ file: process.execPath, args, shell: false });
  expect(() => acpCommand(id, { [spec.env]: './relative' })).toThrow(spec.env);
  vi.stubEnv(spec.env, process.execPath);
  const p = new OpenCodeProvider({ log() {}, emit() {} }, id);
  const info = await p.info();
  expect(info).toMatchObject({ id, installed: true, auth: { loggedIn: false, unknown: true } });
  expect(isSignedIn(info)).toBe(false);
  expect(canUseAgent(info)).toBe(true);
  expect(signedOut(info.auth)).toBe(false);
  expect(await p.limits()).toEqual([]);
  expect(await p.servers()).toEqual([]);
  await expect(p.login()).rejects.toThrow(spec.login);
  await p.dispose();
});

const configOptions = [{ id: 'selection', category: 'model', currentValue: 'one',
  options: [{ group: 'models', name: 'Models', options: [{ value: 'one', name: 'One' }, { value: 'two', name: 'Two' }] }] }];

function peer(id: CliAgent | 'opencode', legacy = false, stored = false) {
  const meta: SessionMeta = { id: 's1', provider: id, cwd: process.cwd(), title: 'Test', titleSource: 'auto',
    providerSessionId: stored ? 's' : undefined, model: '', mode: 'default', status: 'idle', createdAt: 1, updatedAt: 1,
    usage: { inputTokens: 0, outputTokens: 0, turns: 0 } };
  const rt = new SessionRuntime(meta, () => {}, () => {});
  const provider = new OpenCodeProvider({ log() {}, emit() {} }, id);
  const request = vi.fn(async (method: string, _params: unknown): Promise<unknown> => {
    if (method === 'session/new' || method === 'session/load') return legacy
      ? { sessionId: 's', models: { currentModelId: 'one', availableModels: [{ modelId: 'one', name: 'One' }, { modelId: 'two', name: 'Two' }] } }
      : { sessionId: 's', configOptions };
    if (method === 'session/set_model') return {};
    if (method === 'session/set_config_option') return { configOptions: [{ ...configOptions[0], currentValue: 'two' }] };
    if (method === 'session/prompt') {
      update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Reply' } });
      update({ sessionUpdate: 'usage_update', size: 4000, used: 300, cost: { currency: 'USD', amount: 0.02 } });
      return { stopReason: 'end_turn', usage: { inputTokens: 7, outputTokens: 3, cachedReadTokens: 1 } };
    }
    throw new Error('Unexpected request ' + method);
  });
  const acp = { alive: true, init: { agentCapabilities: { loadSession: true } }, request, close: vi.fn() } as unknown as AcpClient;
  vi.spyOn(AcpClient, 'start').mockResolvedValue(acp);
  vi.spyOn(provider, 'servers').mockResolvedValue([]);
  function update(data: object) { acp.onNotification!('session/update', { sessionId: 's', update: data }); }
  const user = () => rt.add<UserItem>({ type: 'user', text: 'Test', state: 'sent' });
  return { provider, rt, acp, request, update, user };
}

it.each(cliAgents)('routes %s model choices, usage and permission requests through its own client', async id => {
  const legacy = false;
  const { provider, rt, acp, request, update, user } = peer(id, legacy);
  const session = await provider.open(rt, {});
  expect(AcpClient.start).toHaveBeenCalledWith(expect.objectContaining({ provider: id }));
  expect(rt.caps?.models.map(m => m.id)).toEqual(['one', 'two']);
  expect(rt.caps?.modes.map(m => m.id)).toEqual(['default']);
  expect(rt.caps?.features.images).toBe(false);
  rt.update({ model: 'two' });
  await session.send(user());
  expect(request.mock.calls.map(c => c[0])).toEqual(['session/new', legacy ? 'session/set_model' : 'session/set_config_option', 'session/prompt']);
  expect(request.mock.calls[1][1]).toEqual(legacy ? { sessionId: 's', modelId: 'two' } : { sessionId: 's', configId: 'selection', value: 'two' });
  expect(rt.items).toContainEqual(expect.objectContaining({ type: 'text', text: 'Reply' }));
  expect(rt.meta.usage).toMatchObject({ inputTokens: 7, outputTokens: 3, cacheReadTokens: 1, contextTokens: 300, contextWindow: 4000, costUsd: 0.02 });
  update({ sessionUpdate: 'usage_update', cost: { currency: 'EUR', amount: 2 } });
  expect(rt.meta.usage.costUsd).toBe(0.02);
  vi.spyOn(rt, 'answersAtOnce').mockReturnValue(true);
  const ask = vi.spyOn(rt, 'requestPermission').mockResolvedValue({ optionId: 'no' });
  const params = { sessionId: 's', toolCall: { toolCallId: 't', kind: 'execute', title: 'Tool' },
    options: [{ optionId: 'yes', kind: 'allow_once' }, { optionId: 'no', kind: 'reject_once' }] };
  expect(await acp.onRequest!('session/request_permission', params)).toEqual({ outcome: { outcome: 'selected', optionId: 'no' } });
  expect(ask).toHaveBeenCalledOnce();
  expect(await acp.onRequest!('session/request_permission', { ...params, options: [{ optionId: 'yes', kind: 'unrecognised' }] })).toEqual({ outcome: { outcome: 'cancelled' } });
  await session.close();
  await provider.dispose();
});

it('keeps OpenRouter routes distinct, including duplicate display names, without a provider prefix', () => {
  const ids = ['openrouter/a/model', 'openrouter/b/model', 'openrouter/c/model-free'];
  const list = acpOptions({ configOptions: [{ id: 'model', options: [{ group: 'openrouter', options: ids.map(value => ({ value, name: 'OpenRouter / Model' })) }] }] });
  const rows = modelsOf(list[0]);
  expect(rows.map(m => [m.group, m.id])).toEqual(ids.map(id => ['OpenRouter', id]));
  expect(rows.map(m => m.name)).toEqual(['Model · a/model', 'Model · b/model', 'Model · c/model-free']);
  const shown = visibleModels('opencode', [{ id: 'openai/model', name: 'Model' }, ...rows], undefined);
  const routers = shown.filter(m => m.id.startsWith('openrouter/'));
  expect(routers.map(m => m.id)).toEqual(ids);
  expect(routers.every(m => !m.name.startsWith('OpenRouter'))).toBe(true);
});

it.each(['opencode', 'mistral'] as const)('never sends through a substitute route for %s', async id => {
  const { provider, rt, request, user } = peer(id);
  const session = await provider.open(rt, {});
  rt.update({ model: 'missing' });
  await session.send(user());
  expect(request.mock.calls.map(c => c[0])).toEqual(['session/new']);
  expect(rt.turnActive).toBe(false);
  await session.close();
  await provider.dispose();
});

it('loads a saved ACP session and refuses to replace it if the CLI cannot resume', async () => {
  const { provider, rt, acp, request } = peer('antigravity', true, true);
  const session = await provider.open(rt, {});
  expect(request.mock.calls[0][0]).toBe('session/load');
  await session.close();
  acp.init.agentCapabilities = {};
  await expect(provider.open(rt, {})).rejects.toThrow('could not reopen');
  expect(request.mock.calls).toHaveLength(1);
  await provider.dispose();
});

it('will not send after the CLI rejects a model change', async () => {
  const { provider, rt, request, user } = peer('grok');
  const session = await provider.open(rt, {});
  request.mockRejectedValueOnce(new Error('Model rejected'));
  rt.update({ model: 'two' });
  await session.send(user());
  expect(request.mock.calls.map(c => c[0])).toEqual(['session/new', 'session/set_config_option']);
  expect(rt.turnActive).toBe(false);
  await session.close();
  await provider.dispose();
});

it('refreshes available models from live configuration updates', async () => {
  const { provider, rt, update } = peer('mistral');
  const session = await provider.open(rt, {});
  update({ sessionUpdate: 'config_option_update', configOptions: [
    { id: 'selection', category: 'model', currentValue: 'new', options: [{ value: 'new', name: 'New' }] },
  ] });
  expect(rt.caps?.models.map(m => m.id)).toEqual(['new']);
  await session.close();
  await provider.dispose();
});
