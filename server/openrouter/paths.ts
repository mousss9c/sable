import path from 'node:path';

/** Sable's own files for OpenRouter: the encrypted credential and the isolated Codex home. */
export const openRouterStoreFile = (home: string) => path.join(home, 'openrouter.json');
export const openRouterCodexHome = (home: string) => path.join(home, 'accounts', 'openrouter', 'codex');
