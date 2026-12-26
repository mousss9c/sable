/** Fixed local transports only. Credentials and billing stay with each CLI. */
export const CLI_AGENTS = {
  grok: {
    name: 'Grok Build', bin: 'grok', args: ['agent', 'stdio'], env: 'SABLE_GROK_BIN',
    install: 'curl -fsSL https://x.ai/cli/install.sh | bash', login: 'grok login',
    hint: 'Use your Grok account or the CLI’s API key settings.',
  },
  gemini: {
    name: 'Gemini CLI', bin: 'gemini', args: ['--acp'], env: 'SABLE_GEMINI_BIN',
    install: 'npm install -g @google/gemini-cli', login: 'gemini',
    hint: 'For eligible Code Assist, API or Vertex accounts. For a personal Google plan use Antigravity.',
  },
  antigravity: {
    name: 'Antigravity', bin: 'agy', args: ['acp'], env: 'SABLE_ANTIGRAVITY_BIN',
    install: 'curl -fsSL https://antigravity.google/cli/install.sh | bash', login: 'agy acp --login',
    hint: 'Google’s CLI for personal Gemini access, including Google AI plans.',
  },
  mistral: {
    name: 'Mistral Vibe', bin: 'vibe-acp', args: [], env: 'SABLE_MISTRAL_BIN',
    install: 'uv tool install --python 3.14 mistral-vibe', login: 'vibe',
    hint: 'Sign in to Mistral or configure your key in Vibe.',
  },
} as const;

export type CliAgent = keyof typeof CLI_AGENTS;
export const cliAgents = Object.keys(CLI_AGENTS) as CliAgent[];
export function isCliAgent(id: unknown): id is CliAgent {
  return typeof id === 'string' && Object.hasOwn(CLI_AGENTS, id);
}
export const isAcpAgent = (id: string) => id === 'opencode' || isCliAgent(id);

export const agentOrder = ['claude', 'codex', 'opencode', ...cliAgents] as const;
export const providerOrder = [...agentOrder, 'demo'] as const;
export const providerNames = {
  claude: 'Claude Code', codex: 'Codex', opencode: 'OpenCode', demo: 'Demo',
  grok: CLI_AGENTS.grok.name, gemini: CLI_AGENTS.gemini.name,
  antigravity: CLI_AGENTS.antigravity.name, mistral: CLI_AGENTS.mistral.name,
};
