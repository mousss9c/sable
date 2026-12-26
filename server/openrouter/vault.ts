import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { writeDurableSync } from '../util/durable';
import { openRouterStoreFile } from './paths';

/**
 * OpenRouter's key is kept only as ciphertext from the system keychain (Electron's safeStorage in
 * the desktop shell). Sable never writes the key itself, never logs it, and never falls back to a
 * plain file when the system cannot encrypt: signing in then stops with a clear message.
 */
export interface SystemVault {
  /** Real encryption is available now (never a plain-text fallback). */
  available(): boolean;
  encrypt(plain: string): string;
  decrypt(cipher: string): string;
}

let vault: SystemVault | undefined;

/** Wired once by the desktop shell (`electron/main.ts`); tests install an in-memory codec. */
export function setOpenRouterVault(next: SystemVault | undefined) {
  vault = next;
}

export function openRouterVaultAvailable(): boolean {
  try {
    return !!vault?.available();
  } catch {
    return false;
  }
}

export const OPENROUTER_VAULT_UNAVAILABLE =
  'OpenRouter needs the system keychain to store its API key encrypted. Unlock the system keychain or use the Sable desktop app, then try again.';

interface StoredCredential {
  version: 1;
  ciphertext: string;
  userId?: string;
  connectedAt: number;
}

function readStored(home: string): StoredCredential | null {
  const file = openRouterStoreFile(home);
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw new Error('The saved OpenRouter sign-in could not be read.');
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('The saved OpenRouter sign-in is damaged.');
  }
  const o = raw as Partial<StoredCredential> | null;
  if (!o || o.version !== 1 || typeof o.ciphertext !== 'string' || !o.ciphertext) throw new Error('The saved OpenRouter sign-in is damaged.');
  return {
    version: 1,
    ciphertext: o.ciphertext,
    ...(typeof o.userId === 'string' && o.userId ? { userId: o.userId } : {}),
    connectedAt: typeof o.connectedAt === 'number' ? o.connectedAt : 0,
  };
}

/** Whether an encrypted OpenRouter credential can be decrypted right now; never returns the key. */
export function openRouterCredentialStatus(home: string): { connected: boolean; userId?: string; error?: string } {
  let stored: StoredCredential | null;
  try {
    stored = readStored(home);
  } catch (err) {
    return { connected: false, error: (err as Error).message };
  }
  if (!stored) return { connected: false };
  if (!openRouterVaultAvailable()) return { connected: false, error: OPENROUTER_VAULT_UNAVAILABLE };
  try {
    const key = vault!.decrypt(stored.ciphertext);
    if (!key) throw new Error('empty');
    return { connected: true, ...(stored.userId ? { userId: stored.userId } : {}) };
  } catch {
    return { connected: false, error: 'The saved OpenRouter sign-in could not be decrypted. Sign in again.' };
  }
}

/** The decrypted key for a child process's environment, or null when none is saved/decryptable. */
export function readOpenRouterKey(home: string): string | null {
  try {
    const stored = readStored(home);
    if (!stored || !openRouterVaultAvailable()) return null;
    const key = vault!.decrypt(stored.ciphertext);
    return key || null;
  } catch {
    return null;
  }
}

/** Encrypts with the system keychain and writes only the ciphertext, owner-readable. */
export function storeOpenRouterCredential(home: string, key: string, userId?: string): void {
  if (!key) throw new Error('OpenRouter did not return a key.');
  if (!openRouterVaultAvailable()) throw new Error(OPENROUTER_VAULT_UNAVAILABLE);
  let ciphertext: string;
  try {
    ciphertext = vault!.encrypt(key);
  } catch {
    throw new Error('The system keychain could not encrypt the OpenRouter key.');
  }
  if (!ciphertext) throw new Error('The system keychain returned no ciphertext.');
  const body: StoredCredential = { version: 1, ciphertext, ...(userId ? { userId } : {}), connectedAt: Date.now() };
  mkdirSync(path.dirname(openRouterStoreFile(home)), { recursive: true, mode: 0o700 });
  writeDurableSync(openRouterStoreFile(home), JSON.stringify(body), { mode: 0o600 });
}

export function clearOpenRouterCredential(home: string): void {
  try {
    rmSync(openRouterStoreFile(home), { force: true });
  } catch {
    /* already absent */
  }
}

export function hasOpenRouterCredential(home: string): boolean {
  return !!openRouterCredentialStatus(home).connected;
}
