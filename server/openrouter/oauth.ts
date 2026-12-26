import { createHash, randomBytes } from 'node:crypto';
import { createServer, type ServerResponse } from 'node:http';

/** Official OpenRouter OAuth PKCE endpoints and localhost callback (see docs/use-cases/oauth-pkce). */
export const OPENROUTER_AUTH_URL = 'https://openrouter.ai/auth';
export const OPENROUTER_KEY_EXCHANGE_URL = 'https://openrouter.ai/api/v1/auth/keys';
export const OPENROUTER_CALLBACK_PATH = '/callback';

export function createPkce(verifier = randomBytes(32).toString('base64url')): { verifier: string; challenge: string } {
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}

export interface AuthUrlOptions {
  callbackUrl?: string;
  challenge: string;
  state?: string;
  keyLabel?: string;
}

/** Builds the official authorization URL. Localhost callbacks use OpenRouter's `callback_url` parameter. */
export function buildAuthorizationUrl(opts: AuthUrlOptions): string {
  const url = new URL(OPENROUTER_AUTH_URL);
  if (opts.callbackUrl) url.searchParams.set('callback_url', opts.callbackUrl);
  url.searchParams.set('code_challenge', opts.challenge);
  url.searchParams.set('code_challenge_method', 'S256');
  if (opts.keyLabel) url.searchParams.set('key_label', opts.keyLabel);
  if (opts.state) url.searchParams.set('state', opts.state);
  return url.href;
}

export type CallbackResult = { kind: 'code'; code: string } | { kind: 'error'; message: string } | { kind: 'ignore' };

/** Reads one callback URL without trusting any page or log: state must match, a code is single-use. */
export function callbackOutcome(rawUrl: string, expectedState: string): CallbackResult {
  let url: URL;
  try {
    url = new URL(rawUrl, 'http://localhost');
  } catch {
    return { kind: 'ignore' };
  }
  if (url.pathname !== OPENROUTER_CALLBACK_PATH) return { kind: 'ignore' };
  const state = url.searchParams.get('state');
  if (!expectedState || state !== expectedState) return { kind: 'ignore' };
  const error = url.searchParams.get('error');
  if (error) return { kind: 'error', message: error === 'access_denied' ? 'OpenRouter access was denied' : 'OpenRouter sign-in failed' };
  const code = url.searchParams.get('code');
  if (!code) return { kind: 'error', message: 'OpenRouter returned no code' };
  return { kind: 'code', code };
}

/** Accepts a pasted code or callback URL for the fallback where a browser cannot return to Sable. */
export function parsePastedCode(input: string, expectedState?: string): string {
  const text = input.trim();
  if (!text) throw new Error('Paste the code from OpenRouter.');
  if (/^https?:\/\//i.test(text) || text.startsWith('?')) {
    const raw = text.startsWith('?') ? `/callback${text}` : text;
    let url: URL;
    try {
      url = new URL(raw, 'http://localhost');
    } catch {
      throw new Error('That is not a valid callback URL.');
    }
    if (expectedState && url.searchParams.get('state') !== expectedState) throw new Error('That sign-in code belongs to another attempt. Start again.');
    const error = url.searchParams.get('error');
    if (error) throw new Error('OpenRouter did not authorize the sign-in.');
    const code = url.searchParams.get('code');
    if (!code) throw new Error('That URL has no authorization code.');
    return code;
  }
  if (/\s/.test(text)) throw new Error('Paste only the authorization code or the full callback URL.');
  return text;
}

export type OpenRouterFetch = typeof fetch;

export interface ExchangeResult {
  key: string;
  userId?: string;
}

/** Exchanges the one-time authorization code for the user's own OpenRouter API key. */
export async function exchangeAuthorizationCode(opts: { code: string; verifier: string; fetchImpl?: OpenRouterFetch }): Promise<ExchangeResult> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  let res: Response;
  try {
    res = await fetchImpl(OPENROUTER_KEY_EXCHANGE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: opts.code, code_verifier: opts.verifier, code_challenge_method: 'S256' }),
    });
  } catch {
    throw new Error('Could not reach OpenRouter to finish the sign-in.');
  }
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    body = undefined;
  }
  if (!res.ok) throw new Error(`OpenRouter refused the sign-in (HTTP ${res.status}).`);
  const o = body as { key?: unknown; user_id?: unknown } | undefined;
  if (!o || typeof o.key !== 'string' || !o.key.trim()) throw new Error('OpenRouter did not return an API key.');
  return { key: o.key.trim(), ...(typeof o.user_id === 'string' && o.user_id ? { userId: o.user_id } : {}) };
}

export interface CallbackSession {
  redirectUri: string;
  code: Promise<string>;
  close(): Promise<void>;
}

const reply = (res: ServerResponse, status: number, message: string) => {
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
    Connection: 'close',
  });
  res.end(`<!doctype html><meta charset="utf-8"><title>Sable</title><body style="font:16px system-ui;padding:2rem;background:#0c0c0e;color:#f2f1ee"><p>${message}</p></body>`);
};

/**
 * Binds a one-shot localhost callback, as OpenRouter's PKCE guide recommends for local apps. Only a
 * request on the exact path with the exact state counts; the code is never logged.
 */
export function listenForCallback(state: string): Promise<CallbackSession> {
  return new Promise((resolveListen, rejectListen) => {
    let resolveCode!: (code: string) => void;
    let rejectCode!: (err: Error) => void;
    const code = new Promise<string>((resolve, reject) => {
      resolveCode = resolve;
      rejectCode = reject;
    });
    // A callback that is never read must not be an unhandled rejection.
    code.catch(() => {});
    let settled = false;
    let closing: Promise<void> | undefined;
    const server = createServer((req, res) => {
      if (req.method !== 'GET') {
        reply(res, 405, 'Method not allowed.');
        return;
      }
      const raw = req.url ?? '/';
      const out = callbackOutcome(raw, state);
      if (out.kind === 'ignore') {
        reply(res, 400, 'This sign-in callback is not valid. Return to Sable and start again.');
        return;
      }
      if (out.kind === 'error') {
        reply(res, 400, 'OpenRouter did not authorize the sign-in. You can close this window and return to Sable.');
        if (!settled) {
          settled = true;
          rejectCode(new Error(out.message));
        }
        return;
      }
      reply(res, 200, 'Signed in to OpenRouter. You can close this window and return to Sable.');
      if (!settled) {
        settled = true;
        resolveCode(out.code);
      }
      res.once('finish', () => void close());
    });
    const close = () => {
      closing ??= new Promise<void>((resolve) => {
        if (!server.listening) return resolve();
        server.close(() => resolve());
        server.closeIdleConnections?.();
      });
      return closing;
    };
    server.once('error', (err) => {
      if (!settled) {
        settled = true;
        rejectCode(err);
      }
      rejectListen(err);
    });
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address !== 'object') {
        rejectListen(new Error('Could not open the local callback for OpenRouter.'));
        return;
      }
      resolveListen({ redirectUri: `http://localhost:${address.port}${OPENROUTER_CALLBACK_PATH}`, code, close });
    });
  });
}
