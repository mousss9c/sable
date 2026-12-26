import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { homedir } from 'node:os';
import type {
  AuthState,
  Capabilities,
  HistoryEntry,
  ModelInfo,
  ProviderInfo,
  ProviderId,
  RateLimit,
  ResetOutcome,
} from '../../shared/protocol';
import type { ProviderContext, ProviderSession } from './types';
import type { SessionRuntime } from '../core/runtime';
import { CodexProvider, COMMANDS } from './codex';
import { PRESETS, modeInfo } from './codex-map';
import { openRouterCodexHome } from '../openrouter/paths';
import { OPENROUTER_VAULT_UNAVAILABLE, clearOpenRouterCredential, openRouterCredentialStatus, openRouterVaultAvailable, readOpenRouterKey, storeOpenRouterCredential } from '../openrouter/vault';
import { buildAuthorizationUrl, createPkce, exchangeAuthorizationCode, listenForCallback, parsePastedCode, type CallbackSession, type OpenRouterFetch } from '../openrouter/oauth';
import { fetchOpenRouterCredits, fetchOpenRouterKey, fetchOpenRouterModels, mapOpenRouterLimits, mapOpenRouterModels } from '../openrouter/api';
import { ensureOpenRouterCodexConfig } from '../openrouter/codex-config';

export interface OpenRouterDeps {
  fetchImpl?: OpenRouterFetch;
  listen?: (state: string) => Promise<CallbackSession>;
}

interface LoginFlow {
  state: string;
  session: CallbackSession;
  resolveCode: (code: string) => void;
  rejectCode: (err: Error) => void;
  cancelled: boolean;
}

const MODEL_TTL_MS = 5 * 60_000;
const LIMIT_TTL_MS = 60_000;

/**
 * OpenRouter as its own provider. OpenRouter serves no agent, so Sable runs the installed Codex CLI
 * as its engine in an isolated CODEX_HOME, with OpenRouter's OAuth PKCE key in the process
 * environment only; the user's own Codex account and global config are never read or changed.
 */
export class OpenRouterProvider extends CodexProvider {
  override readonly id = 'openrouter' as const;
  override readonly name = 'OpenRouter';
  private readonly deps: OpenRouterDeps;
  private loginFlow?: LoginFlow;
  private modelCache?: { at: number; list: ModelInfo[] };
  private modelLoading?: Promise<ModelInfo[]>;
  private limitCache?: { at: number; limits: RateLimit[] };
  private limitRun?: Promise<RateLimit[]>;

  constructor(ctx: ProviderContext, delegateOwner?: CodexProvider, deps: OpenRouterDeps = {}) {
    super(ctx, delegateOwner);
    this.deps = deps;
  }

  private homeDir(): string {
    return this.ctx.home ?? process.env.SABLE_HOME ?? path.join(homedir(), '.sable');
  }

  override configHome(): string {
    return openRouterCodexHome(this.homeDir());
  }

  /** The isolated Codex home plus the decrypted key in the child's environment, never in a file. */
  protected override envForProcess(): Record<string, string> | undefined {
    const home = this.configHome();
    ensureOpenRouterCodexConfig(home);
    const key = readOpenRouterKey(this.homeDir());
    return { CODEX_HOME: home, ...(key ? { OPENROUTER_API_KEY: key } : {}) };
  }

  override forDelegate(): CodexProvider {
    return new OpenRouterProvider(this.ctx, this, this.deps);
  }

  private authState(): AuthState {
    const status = openRouterCredentialStatus(this.homeDir());
    return status.connected ? { loggedIn: true, method: 'openrouter' } : { loggedIn: false };
  }

  override async info(force = false): Promise<ProviderInfo> {
    const v = await this.version(force);
    return {
      id: 'openrouter',
      name: 'OpenRouter',
      installed: v.installed,
      ...(v.version ? { version: v.version } : {}),
      auth: this.authState(),
      ...(!v.installed && v.problem ? { problem: v.problem } : {}),
    };
  }

  /** Official OpenRouter OAuth PKCE: localhost callback, code exchange, key encrypted by the system. */
  override async login(): Promise<void> {
    if (!openRouterVaultAvailable()) throw new Error(OPENROUTER_VAULT_UNAVAILABLE);
    if (this.loginFlow) await this.cancelLogin();
    const state = randomBytes(16).toString('base64url');
    const { verifier, challenge } = createPkce();
    const session = await (this.deps.listen ?? listenForCallback)(state);
    let resolveCode!: (code: string) => void;
    let rejectCode!: (err: Error) => void;
    const codePromise = new Promise<string>((resolve, reject) => {
      resolveCode = resolve;
      rejectCode = reject;
    });
    codePromise.catch(() => {});
    session.code.then(resolveCode, rejectCode);
    const flow: LoginFlow = { state, session, resolveCode, rejectCode, cancelled: false };
    this.loginFlow = flow;
    try {
      const url = buildAuthorizationUrl({ callbackUrl: session.redirectUri, challenge, state, keyLabel: 'Sable' });
      this.ctx.emit({ type: 'auth.progress', provider: 'openrouter', state: 'url', url, message: 'Sign in to OpenRouter in your browser' });
      const code = await codePromise;
      if (flow.cancelled || this.loginFlow !== flow) throw new Error('Sign-in cancelled');
      const fetched = this.deps.fetchImpl ?? fetch;
      const exchanged = await exchangeAuthorizationCode({ code, verifier, fetchImpl: fetched });
      if (flow.cancelled || this.loginFlow !== flow) throw new Error('Sign-in cancelled');
      // Read the key once before saving it, so a key OpenRouter refuses is never kept.
      await fetchOpenRouterKey(exchanged.key, fetched);
      if (flow.cancelled || this.loginFlow !== flow) throw new Error('Sign-in cancelled');
      storeOpenRouterCredential(this.homeDir(), exchanged.key, exchanged.userId);
      ensureOpenRouterCodexConfig(this.configHome());
      this.modelCache = undefined;
      this.limitCache = undefined;
      await this.resetEngineForSignOut();
    } finally {
      if (this.loginFlow === flow) this.loginFlow = undefined;
      await session.close().catch(() => {});
    }
  }

  override async cancelLogin(): Promise<void> {
    const flow = this.loginFlow;
    if (!flow) return;
    this.loginFlow = undefined;
    flow.cancelled = true;
    flow.rejectCode(new Error('Sign-in cancelled'));
    await flow.session.close().catch(() => {});
  }

  /** A code or callback URL pasted from the browser, where the localhost return cannot be reached. */
  async submitLoginCode(input: string): Promise<void> {
    const flow = this.loginFlow;
    if (!flow) throw new Error('No OpenRouter sign-in is in progress.');
    flow.resolveCode(parsePastedCode(input, flow.state));
  }

  override async logout(): Promise<void> {
    await this.cancelLogin();
    clearOpenRouterCredential(this.homeDir());
    this.modelCache = undefined;
    this.limitCache = undefined;
    this.limitRun = undefined;
    await this.resetEngineForSignOut();
  }

  override async open(rt: SessionRuntime, opts: { loadTranscript?: boolean; chainFrom?: string }): Promise<ProviderSession> {
    if (!readOpenRouterKey(this.homeDir())) throw new Error('OpenRouter is not signed in. Sign in from Settings › Accounts.');
    return super.open(rt, opts);
  }

  override async history(cwd?: string, limit = 50): Promise<HistoryEntry[]> {
    if (!readOpenRouterKey(this.homeDir())) return [];
    const list = await super.history(cwd, limit);
    return list.map((entry) => ({ ...entry, provider: 'openrouter' as ProviderId }));
  }

  private async models(): Promise<ModelInfo[]> {
    if (this.modelCache && Date.now() - this.modelCache.at < MODEL_TTL_MS) return this.modelCache.list;
    if (this.modelLoading) return this.modelLoading;
    const run = (async () => {
      try {
        const rows = await fetchOpenRouterModels(readOpenRouterKey(this.homeDir()), this.deps.fetchImpl ?? fetch);
        const list = mapOpenRouterModels(rows);
        if (list.length) {
          this.modelCache = { at: Date.now(), list };
          return list;
        }
        throw new Error('OpenRouter returned no models.');
      } catch (err) {
        this.ctx.log('[openrouter] models failed:', (err as Error).message);
        if (this.modelCache) return this.modelCache.list;
        // The documented router slug keeps the picker usable while the catalog is unreachable.
        return [{ id: 'openrouter/auto', name: 'Auto Router', isDefault: true, picker: true }];
      }
    })();
    this.modelLoading = run;
    void run.finally(() => { if (this.modelLoading === run) this.modelLoading = undefined; }).catch(() => {});
    return run;
  }

  override async caps(): Promise<Capabilities> {
    const models = await this.models();
    return {
      models,
      modes: PRESETS.map(modeInfo),
      commands: COMMANDS,
      skills: [],
      agents: [],
      mcpServers: [],
      tools: ['shell', 'apply_patch', 'update_plan', 'web_search', 'view_image'],
      skillTrigger: '$',
      features: { images: true, thinking: true, rewind: false, steer: true, compact: true, fast: false, ultracode: false, browser: false, computerUse: false, linkedBrowserComputer: false, remoteControl: false },
    };
  }

  override limits(force: boolean | 'fresh' = false): Promise<RateLimit[]> {
    const cached = () => this.limitCache?.limits ?? [];
    if (!force && this.limitCache && Date.now() - this.limitCache.at < LIMIT_TTL_MS) return Promise.resolve(cached());
    if (this.limitRun) return force === 'fresh' ? this.limitRun.then(() => this.limits(force)) : this.limitRun;
    const key = readOpenRouterKey(this.homeDir());
    if (!key) return Promise.resolve([]);
    const run = (async () => {
      const fetched = this.deps.fetchImpl ?? fetch;
      const [keyData, credits] = await Promise.all([fetchOpenRouterKey(key, fetched), fetchOpenRouterCredits(key, fetched)]);
      const { limits, meta } = mapOpenRouterLimits(keyData, credits ?? undefined);
      this.limitCache = { at: Date.now(), limits };
      this.ctx.emit({ type: 'limits.updated', provider: 'openrouter', limits, meta });
      return limits;
    })()
      .catch((err) => {
        this.ctx.log('[openrouter] limits failed:', (err as Error).message);
        return cached();
      });
    this.limitRun = run;
    void run.finally(() => { if (this.limitRun === run) this.limitRun = undefined; }).catch(() => {});
    return run;
  }

  override async quickTitle(prompt: Parameters<CodexProvider['quickTitle']>[0], signal: AbortSignal, holds?: () => boolean): Promise<string | null> {
    if (!readOpenRouterKey(this.homeDir())) return null;
    return super.quickTitle(prompt, signal, holds);
  }

  override async useReset(_key: string): Promise<ResetOutcome> {
    throw new Error('OpenRouter does not provide reset credits.');
  }
}
