import type { LimitsMeta, ModelInfo, RateLimit } from '../../shared/protocol';

export const OPENROUTER_API_BASE = 'https://openrouter.ai/api/v1';
export type OpenRouterFetch = typeof fetch;

export interface OpenRouterKeyData {
  label?: string;
  usage?: number;
  usage_daily?: number;
  usage_weekly?: number;
  usage_monthly?: number;
  limit?: number | null;
  limit_remaining?: number | null;
  limit_reset?: string | null;
  effective_budget?: { resets_at?: string | null; remaining_usd?: number | null } | null;
  is_free_tier?: boolean;
}

export interface OpenRouterCreditsData {
  total_credits: number;
  total_usage: number;
}

export interface OpenRouterModel {
  id: string;
  name?: string;
  description?: string;
  context_length?: number;
  supported_parameters?: string[];
  architecture?: { output_modalities?: string[]; input_modalities?: string[] };
}

async function getJson(url: string, key: string | undefined, fetchImpl: OpenRouterFetch): Promise<{ status: number; body: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  timer.unref?.();
  let res: Response;
  try {
    res = await fetchImpl(url, {
      method: 'GET',
      headers: { Accept: 'application/json', ...(key ? { Authorization: `Bearer ${key}` } : {}) },
      signal: controller.signal,
    });
  } catch {
    throw new Error('Could not reach OpenRouter.');
  } finally {
    clearTimeout(timer);
  }
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    body = undefined;
  }
  return { status: res.status, body };
}

/** GET /api/v1/key — any API key: key label, spend and per-key cap (USD). */
export async function fetchOpenRouterKey(key: string, fetchImpl: OpenRouterFetch = fetch): Promise<OpenRouterKeyData> {
  const { status, body } = await getJson(`${OPENROUTER_API_BASE}/key`, key, fetchImpl);
  if (status === 401 || status === 403) throw new Error('OpenRouter did not accept the saved key.');
  if (status < 200 || status >= 300) throw new Error(`OpenRouter key details failed (HTTP ${status}).`);
  const data = (body as { data?: unknown } | undefined)?.data;
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('OpenRouter returned an unexpected key answer.');
  return data as OpenRouterKeyData;
}

/** GET /api/v1/credits — account balance when this key may read it (403 otherwise, handled as absent). */
export async function fetchOpenRouterCredits(key: string, fetchImpl: OpenRouterFetch = fetch): Promise<OpenRouterCreditsData | null> {
  let reply: { status: number; body: unknown };
  try {
    reply = await getJson(`${OPENROUTER_API_BASE}/credits`, key, fetchImpl);
  } catch {
    return null;
  }
  if (reply.status === 401 || reply.status === 403 || reply.status === 404) return null;
  if (reply.status < 200 || reply.status >= 300) return null;
  const data = (reply.body as { data?: unknown } | undefined)?.data as Record<string, unknown> | undefined;
  const total = data?.total_credits;
  const usage = data?.total_usage;
  if (typeof total !== 'number' || !Number.isFinite(total) || typeof usage !== 'number' || !Number.isFinite(usage)) return null;
  return { total_credits: total, total_usage: usage };
}

/** GET /api/v1/models — the catalog the user can pick from. Batch-only variants are left out. */
export async function fetchOpenRouterModels(key: string | null | undefined, fetchImpl: OpenRouterFetch = fetch): Promise<OpenRouterModel[]> {
  const { status, body } = await getJson(`${OPENROUTER_API_BASE}/models`, key ?? undefined, fetchImpl);
  if (status < 200 || status >= 300) throw new Error(`OpenRouter models failed (HTTP ${status}).`);
  const data = (body as { data?: unknown } | undefined)?.data;
  if (!Array.isArray(data)) return [];
  return data.filter((m): m is OpenRouterModel => {
    if (!m || typeof m !== 'object') return false;
    const o = m as Partial<OpenRouterModel>;
    if (typeof o.id !== 'string' || !o.id || o.id.endsWith(':batch')) return false;
    const outputs = o.architecture?.output_modalities;
    return !outputs || outputs.includes('text');
  });
}

const clampPct = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
const money = (n: number) => Math.round(n * 100);
const dateMs = (value: string | null | undefined): number | undefined => {
  if (!value) return undefined;
  const t = Date.parse(value);
  return Number.isFinite(t) ? t : undefined;
};

/** OpenRouter model list as Sable's model rows. Highlights the router model as the default. */
export function mapOpenRouterModels(models: readonly OpenRouterModel[]): ModelInfo[] {
  const out: ModelInfo[] = models.filter((m) => !m.id.endsWith(':batch')).map((m) => {
    const reasoning = Array.isArray(m.supported_parameters) && m.supported_parameters.includes('reasoning_effort');
    return {
      id: m.id,
      name: typeof m.name === 'string' && m.name.trim() ? m.name.trim() : m.id,
      ...(typeof m.description === 'string' && m.description.trim() ? { description: m.description.trim() } : {}),
      ...(reasoning ? { efforts: ['low', 'medium', 'high'] as ModelInfo['efforts'] } : {}),
      picker: true,
    };
  });
  const auto = out.find((m) => m.id === 'openrouter/auto');
  if (auto) auto.isDefault = true;
  else if (out[0]) out[0].isDefault = true;
  return out;
}

/** Maps the /key and /credits answers to Sable's rows and credits line. */
export function mapOpenRouterLimits(key: OpenRouterKeyData | undefined, credits: OpenRouterCreditsData | undefined): { limits: RateLimit[]; meta: LimitsMeta } {
  const limits: RateLimit[] = [];
  const meta: LimitsMeta = {};
  if (credits) {
    const total = credits.total_credits;
    const usage = credits.total_usage;
    if (total > 0) limits.push({ id: 'openrouter:credits', label: 'Credits used', percent: clampPct((usage / total) * 100) });
    meta.extra = {
      enabled: true,
      used: money(usage),
      limit: money(total),
      currency: 'USD',
      balance: money(Math.max(0, total - usage)),
    };
    meta.planLimits = total > 0;
    return { limits, meta };
  }
  if (key) {
    const usage = typeof key.usage === 'number' && Number.isFinite(key.usage) ? key.usage : 0;
    const limit = typeof key.limit === 'number' && Number.isFinite(key.limit) && key.limit > 0 ? key.limit : undefined;
    const remaining = typeof key.limit_remaining === 'number' && Number.isFinite(key.limit_remaining) ? Math.max(0, key.limit_remaining) : undefined;
    const resetsAt = dateMs(key.effective_budget?.resets_at);
    if (limit) {
      limits.push({ id: 'openrouter:key', label: 'Key limit', percent: clampPct((usage / limit) * 100), ...(resetsAt ? { resetsAt } : {}) });
      meta.planLimits = true;
    } else {
      meta.planLimits = false;
    }
    if (usage > 0 || limit || remaining !== undefined) {
      meta.extra = {
        enabled: true,
        used: money(usage),
        ...(limit ? { limit: money(limit) } : {}),
        currency: 'USD',
        ...(remaining !== undefined ? { balance: money(remaining) } : {}),
        ...(resetsAt ? { resetsAt } : {}),
      };
    }
  }
  return { limits, meta };
}
