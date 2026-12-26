import type { ProviderInfo } from '@shared/protocol';

/** The visible phases of the Check again control: idle, checking, then found, absent or error. */
export type CheckPhase = 'idle' | 'checking' | 'found' | 'absent' | 'error';

export type CheckResponse = { ok: true; info: ProviderInfo } | { ok: false; error?: string };

/** Turn the bridge's answer into what the card shows. Pure, so the states are tested without a window. */
export function checkOutcome(res: CheckResponse | undefined): { phase: Exclude<CheckPhase, 'idle' | 'checking'>; detail?: string } {
  if (!res || !res.ok) return { phase: 'error', detail: res && !res.ok ? res.error : 'No answer' };
  if (res.info.installed) return { phase: 'found' };
  return { phase: 'absent' };
}

export function checkWord(phase: CheckPhase): string | undefined {
  switch (phase) {
    case 'checking':
      return 'Checking';
    case 'found':
      return 'Found';
    case 'absent':
      return 'Not found';
    case 'error':
      return 'Could not check';
    default:
      return undefined;
  }
}

/** The sentence under a missing agent's name while Check again runs and after its result. */
export function agentStateWord(phase: 'loading' | 'missing', check: CheckPhase): string {
  if (phase === 'loading' && check === 'idle') return 'Looking for it on this computer';
  if (check === 'checking') return 'Checking for it on this computer';
  if (check === 'found') return 'Found on this computer';
  if (check === 'absent') return 'Not found on this computer';
  if (check === 'error') return 'Could not check for it';
  return 'Not installed on this computer';
}
