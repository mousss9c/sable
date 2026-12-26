import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ModelInfo } from '../shared/protocol';
import { modelDisplayName } from '../shared/model-name';
import { modelsOf } from '../server/providers/opencode-map';
import { chosenName, modelName, modelNameById } from '../src/lib/models';

const read = (p: string) => readFileSync(path.join(__dirname, '..', p), 'utf8').replace(/\r\n/g, '\n');

describe('model names lead with the model, not its provider', () => {
  it('strips the provider labels agents put in front of model names', () => {
    expect(modelDisplayName('OpenCode API / DeepSeek V3.2')).toBe('DeepSeek V3.2');
    expect(modelDisplayName('OpenRouter · OpenRouter / Claude Sonnet 4.5')).toBe('Claude Sonnet 4.5');
    expect(modelDisplayName('OpenRouter / OpenRouter · GPT-5.2')).toBe('GPT-5.2');
    expect(modelDisplayName('OpenCode Zen / Big Pickle')).toBe('Big Pickle');
    expect(modelDisplayName('Big Pickle')).toBe('Big Pickle');
  });

  it('modelsOf keeps OpenCode API and OpenRouter labels out of the listed names', () => {
    const rows = modelsOf({
      id: 'model',
      options: [
        { value: 'opencode/deepseek-v3.2', name: 'OpenCode API / DeepSeek V3.2' },
        { value: 'opencode/big-pickle', name: 'OpenCode API / Big Pickle' },
        { value: 'openrouter/anthropic/claude-sonnet-4.5', name: 'OpenRouter · OpenRouter / Claude Sonnet 4.5' },
        { value: 'openrouter/openai/gpt-5.2', name: 'OpenRouter · OpenRouter / GPT-5.2' },
      ],
    });
    expect(rows.map((m) => [m.group, m.name])).toEqual([
      ['OpenCode Zen', 'DeepSeek V3.2'],
      ['OpenCode Zen', 'Big Pickle'],
      ['OpenRouter', 'Claude Sonnet 4.5'],
      ['OpenRouter', 'GPT-5.2'],
    ]);
  });

  it('tells duplicate OpenRouter titles apart after the model name, never before it', () => {
    const rows = modelsOf({
      id: 'model',
      options: [
        { value: 'openrouter/a/model', name: 'OpenRouter · OpenRouter / Model' },
        { value: 'openrouter/b/model', name: 'OpenRouter / Model' },
      ],
    });
    expect(rows.map((m) => m.name)).toEqual(['Model · a/model', 'Model · b/model']);
    expect(rows.every((m) => !m.name.startsWith('OpenRouter'))).toBe(true);
  });

  it('cleans names that already arrived from an older answer, including in the chosen model', () => {
    const polluted: ModelInfo = { id: 'openrouter/anthropic/claude-sonnet-4.5', name: 'OpenRouter · OpenRouter / Claude Sonnet 4.5', group: 'OpenRouter' };
    expect(modelName(polluted)).toBe('Claude Sonnet 4.5');
    expect(chosenName(polluted.id, polluted, [polluted])).toBe('Claude Sonnet 4.5');
    expect(modelNameById('openrouter/anthropic/claude-sonnet-4-5', undefined)).toBe('Sonnet 4.5');
  });

  it('wires full-name titles and wider lists on desktop and phone', () => {
    const phrase = read('src/features/composer/Phrase.tsx');
    const css = read('src/features/composer/composer.css');
    const panel = Number(/export const PANEL_W = (\d+);/.exec(phrase)?.[1]);
    expect(panel).toBe(320);
    expect(css).toContain(`width: ${panel}px;`);
    expect(phrase).toContain('<span className="mm-name truncate" title={n}>');
    expect(phrase).toContain('title={name}');
    const setup = read('mobile/src/screens/Setup.tsx');
    expect(setup).toContain('title={m.name}');
    expect(setup).toContain('title={model}');
    const sheets = read('mobile/src/styles/sheets.css');
    expect(sheets).toMatch(/\.mp-models \.mp-name \{[^}]*white-space: normal;/s);
    expect(sheets).toContain('-webkit-line-clamp: 2;');
    expect(read('src/features/settings/Models.tsx')).toContain('title={o.label}');
  });
});
