import { openRouterConnected } from '@shared/provider-marks';
import { DEFAULT_ACCOUNT } from '@shared/protocol';
import { useState } from 'react';
import { ProviderMark, Ring } from '@/art/Logo';
import { CopyButton } from '@/components/CopyButton';
import { Icon } from '@/icons';
import { accountKey, useStore } from '@/state/store';
import { cancelLogin, checkProvider, connectOpenRouter } from '@/state/actions';
import { CheckAgain, DrawnCheck } from './Connect';
import { checkOutcome, checkWord, type CheckPhase } from './check';
import { INSTALL } from './plan';
import './connect.css';

/**
 * OpenRouter is a model provider inside OpenCode, not an agent of its own. Its card in Accounts shows
 * whether OpenCode has an OpenRouter connection and opens OpenCode's own sign-in dialog in a terminal:
 * Sable never sees or stores the key. When OpenCode is missing it says so with its install command.
 */
export function OpenRouterConnect() {
  const info = useStore((s) => s.providers.opencode);
  const flow = useStore((s) => s.auth[accountKey('opencode', DEFAULT_ACCOUNT)]);
  const [phase, setPhase] = useState<CheckPhase>('idle');
  const [detail, setDetail] = useState<string>();
  const check = {
    phase,
    detail,
    run: async () => {
      setPhase('checking');
      setDetail(undefined);
      const out = checkOutcome(await checkProvider('opencode'));
      setPhase(out.phase);
      setDetail(out.detail);
    },
  };
  const installed = !!info?.installed;
  const connected = installed && openRouterConnected(info?.auth);
  const busy = flow?.state === 'started' || flow?.state === 'url';
  const failed = flow?.state === 'error' || flow?.state === 'timeout';
  const note =
    failed
      ? flow?.state === 'timeout'
        ? 'Connection timed out'
        : flow?.message || 'Connection did not finish'
      : busy
        ? flow?.message || 'Finish connecting OpenRouter in the window that opened'
        : connected
          ? 'Connected'
          : 'Not connected';

  return (
    <article className="cc" data-provider="openrouter" data-spot aria-label="OpenRouter">
      <div className="acc" data-phase={failed ? 'error' : busy ? 'url' : connected ? 'in' : 'out'}>
        <div className="acc-line">
          <ProviderMark provider="openrouter" size={24} className="cc-mark" />
          <span className="acc-id">
            <span className="acc-top">
              <span className="acc-agent">OpenRouter</span>
              <span className="acc-sub">via OpenCode</span>
            </span>
            <span className={failed ? 'acc-sub acc-error' : 'acc-sub'} title={failed ? note : undefined}>
              {busy && <Ring size={11} label={null} />} {note}
            </span>
          </span>
          <span className="acc-actions">
            {busy ? (
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => void cancelLogin('opencode')}>
                Cancel
              </button>
            ) : installed ? (
              <>
                {connected ? (
                  <button type="button" className="btn btn-sm btn-ghost" onClick={() => void connectOpenRouter()}>
                    Reconnect
                  </button>
                ) : (
                  <button type="button" className="btn btn-sm btn-primary" onClick={() => void connectOpenRouter()}>
                    <Icon name="sign-in" size={14} />
                    Connect
                  </button>
                )}
                <CheckAgain check={check} />
              </>
            ) : (
              <CheckAgain check={check} />
            )}
          </span>
        </div>
        {!installed && (
          <div className="acc-install">
            <span className="acc-install-label">
              {!info ? 'Looking for OpenCode on this computer' : checkWord(phase) === 'Not found' ? 'Not found on this computer' : checkWord(phase) === 'Could not check' ? 'Could not check for OpenCode' : 'OpenCode is not installed on this computer'}
            </span>
            {info && (
              <>
                <span className="acc-install-label">Install OpenCode, then check again.</span>
                <div className="acc-cmd well">
                  <code className="truncate">{INSTALL.opencode}</code>
                  <CopyButton text={INSTALL.opencode ?? ''} label="Copy OpenCode install command" />
                </div>
              </>
            )}
          </div>
        )}
        {installed && (
          <div className="acc-install">
            <span className="acc-install-label">
              OpenRouter connects through OpenCode's own sign-in window. Sable does not see or store the key. Paid models use credits.
            </span>
            {connected && <span className="acc-sub"><DrawnCheck /> OpenCode has an OpenRouter credential</span>}
          </div>
        )}
      </div>
    </article>
  );
}
