/** The animated field follows the chosen provider's hue; Claude and Codex stay as they were. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PROVIDER_BACKDROP_COLORS } from '@shared/provider-marks';
import { fieldPalette } from '../src/art/backdrop-look';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const field = read('src/art/field.ts');
const mobileField = read('mobile/src/ui/Field.tsx');

describe('provider field colours', () => {
  it('uses the exact requested hue for the light stop of each added provider', () => {
    expect(PROVIDER_BACKDROP_COLORS).toEqual({ opencode: '#D9C3A0', antigravity: '#6F3B63', grok: '#7C7C82', mistral: '#FB510E', openrouter: '#C9FF01' });
    for (const hex of Object.values(PROVIDER_BACKDROP_COLORS)) {
      expect(field).toContain(hex);
      expect(mobileField).toContain(hex);
    }
  });

  it('maps every added provider (and OpenRouter) to its own palette on home and in a chat', () => {
    expect(fieldPalette('agent', 'opencode', 'home', false)).toBe('sand');
    expect(fieldPalette('agent', 'antigravity', 'ground', false)).toBe('mauve');
    expect(fieldPalette('agent', 'grok', 'ground', false)).toBe('stone');
    expect(fieldPalette('agent', 'mistral', 'ground', false)).toBe('orange');
    expect(fieldPalette('agent', 'openrouter', 'ground', false)).toBe('lime');
    expect(fieldPalette('agent', 'openrouter', 'home', true)).toBe('lime');
    // Claude and Codex keep their palettes.
    expect(fieldPalette('agent', 'claude', 'ground', false)).toBe('ember');
    expect(fieldPalette('agent', 'codex', 'ground', false)).toBe('iris');
  });

  it('keeps OpenCode sand even with an OpenRouter model, while direct OpenRouter stays lime', () => {
    const session = read('src/features/session/SessionView.tsx');
    expect(session).not.toContain('markProviderFor');
    expect(session).toContain('const fieldProvider = provider;');
    const backdrop = read('src/art/Backdrop.tsx');
    expect(backdrop).not.toContain('isOpenRouterModel');
    expect(backdrop).not.toContain('homeOpenRouter');
    expect(backdrop).toContain('provider ?? homeProvider');
    const mobile = read('mobile/src/ui/Field.tsx');
    expect(mobile).toContain("if (p === 'opencode') return 'sand'");
    expect(mobile).toContain("if (p === 'openrouter') return 'lime'");
    expect(read('mobile/src/screens/Chat.tsx')).toContain('paletteFor(s.provider, s.model)');
  });
});
