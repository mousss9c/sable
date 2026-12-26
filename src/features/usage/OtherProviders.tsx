import { useEffect, useMemo } from 'react';
import { ProviderMark } from '@/art/Logo';
import { useNow } from '@/lib/useNow';
import { refreshLimits } from '@/state/actions';
import { accountKey, useStore } from '@/state/store';
import { markName, NO_USAGE, OTHER_PROVIDERS, providerHelp, sessionTokens, usageLine } from './providers';
import './usage.css';

/**
 * Settings › Usage: the added providers beside Claude Code and Codex. Only what the tool or service
 * really reports is shown: OpenCode Go's limits from `opencode api experimental.usage.limits`, and the
 * tokens Sable itself received from each agent's turn usage. Everything else reads Non communiqué.
 */
export function OtherProvidersUsage() {
  const ready = useStore((s) => s.ready);
  const providers = useStore((s) => s.providers);
  const reports = useStore((s) => s.limitReports);
  const sessions = useStore((s) => s.sessions);
  const now = useNow();
  const opencode = !!providers.opencode?.installed;
  const opencodeRead = useStore((s) => s.limitReports[accountKey('opencode', 'default')]?.readAt !== undefined);
  useEffect(() => {
    // Read OpenCode Go's limits once when the view opens, as the account switcher does.
    if (ready && opencode && !opencodeRead) void refreshLimits('opencode');
  }, [ready, opencode, opencodeRead]);

  const rows = useMemo(
    () =>
      OTHER_PROVIDERS.map((provider) => {
        const installed = provider === 'openrouter' ? !!providers.opencode?.installed : !!providers[provider]?.installed;
        // A single OpenCode row carries the tokens; OpenRouter stays Non communiqué unless its service reports data.
        const tokens = provider === 'openrouter' ? 0 : sessionTokens(sessions, provider);
        const report = provider === 'openrouter' ? undefined : reports[accountKey(provider, 'default')];
        return { provider, installed, tokens, report, text: usageLine(provider, report, tokens, now), help: providerHelp(provider, installed, report, tokens) };
      }),
    [providers, reports, sessions, now],
  );

  return (
    <section className="set-group" aria-labelledby="up-title">
      <header className="set-group-head">
        <h3 className="set-group-title" id="up-title">
          Other providers
        </h3>
      </header>
      <div className="card set-card up-card" data-spot>
        {rows.map(({ provider, installed, tokens, report, text, help }) => (
          <div key={provider} className="set-row up-row" data-off={!installed || undefined}>
            <div className="set-row-text">
              <div className="set-row-label up-name">
                <ProviderMark provider={provider} size={15} />
                <span>{markName(provider)}</span>
              </div>
              <div className="set-row-help">{help}</div>
            </div>
            <div className="set-row-control up-value" aria-label={`${markName(provider)} usage: ${text}`}>
              {text}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

