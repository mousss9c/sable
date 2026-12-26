import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { writeDurableSync } from '../util/durable';

/**
 * The isolated Codex home Sable uses for OpenRouter. Official OpenRouter docs configure Codex's
 * `model_providers.openrouter` with the API base and a command that echoes $OPENROUTER_API_KEY:
 * no key is written here; the key reaches the process only through its environment.
 */
export function openRouterCodexConfig(platform: NodeJS.Platform = process.platform): string {
  const auth =
    platform === 'win32'
      ? `[model_providers.openrouter.auth]\ncommand = "powershell"\nargs = ["-NoProfile", "-Command", "Write-Output $env:OPENROUTER_API_KEY"]\n`
      : `[model_providers.openrouter.auth]\ncommand = "sh"\nargs = ["-c", "echo $OPENROUTER_API_KEY"]\n`;
  return `model_provider = "openrouter"\nmodel = "openrouter/auto"\n\n[model_providers.openrouter]\nname = "openrouter"\nbase_url = "https://openrouter.ai/api/v1"\n\n${auth}`;
}

export function ensureOpenRouterCodexConfig(codexHome: string, platform: NodeJS.Platform = process.platform): string {
  const dir = path.resolve(codexHome);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, 'config.toml');
  const wanted = openRouterCodexConfig(platform);
  let current: string | undefined;
  try {
    current = readFileSync(file, 'utf8');
  } catch {
    /* first sign-in */
  }
  if (current !== wanted) writeDurableSync(file, wanted, { mode: 0o600 });
  return file;
}
