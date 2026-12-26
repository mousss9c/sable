/**
 * GPT names in one family: Codex says "GPT-6.3-Astra" for one model and "GPT-6.1 Terra" for the next;
 * Sable reads "GPT-6.3 Astra", "GPT-6.1 Terra": the version on GPT with a hyphen, as OpenAI writes
 * "GPT-5", and the model's own name after a space ("GPT-5.3-Codex-Spark" → "GPT-5.3 Codex Spark").
 * One rule for the window (src/lib/models.ts) and the bridge's words (a CLI update's toast).
 */
export function gptName(name: string): string {
  const m = /^GPT-(\d+(?:\.\d+)*)-([A-Za-z][\w-]*)$/.exec(name);
  return m ? `GPT-${m[1]} ${m[2].replace(/-/g, ' ')}` : name;
}


/**
 * The model's own name, without the provider label some agents put in front of it:
 * "OpenCode API / DeepSeek V3.2" → "DeepSeek V3.2", "OpenRouter · OpenRouter / Claude Sonnet 4.5"
 * → "Claude Sonnet 4.5". The mark and the group heading already say where it comes from.
 */
export function modelDisplayName(name: string): string {
  const original = name.trim();
  let out = original;
  const prefix = /^(?:OpenCode\s+(?:API|Zen|Go)|OpenRouter|OpenAI|Anthropic|Google|xAI|GitHub\s+Copilot)\s*(?:\/|·)\s*/i;
  for (let i = 0; i < 6; i++) {
    const next = out.replace(prefix, '').trim();
    if (next === out) break;
    out = next;
  }
  return out || original;
}
