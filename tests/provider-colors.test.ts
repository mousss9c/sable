import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isOpenRouterModel, markProviderFor, PROVIDER_MARK_COLORS } from '../shared/provider-marks';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const desktopCss = read('src/art/art.css');
const mobileCss = read('mobile/src/styles/base.css');
const tokens = read('src/styles/tokens.css');
const mobileTokens = read('mobile/src/styles/base.css');

function lin(c: number) {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}
function lum(hex: string) {
  const h = hex.replace('#', '');
  const rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map(lin);
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}
function contrast(a: string, b: string) {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const ink = ['#070708', '#0c0c0e', '#141417', '#121214', '#18181b', '#1f1f23', '#27272c'];
const light = ['#ffffff', '#f2f1ee', '#e4e2dd'];

describe('provider mark colours', () => {
  it('keeps the requested hues exact', () => {
    expect(PROVIDER_MARK_COLORS).toEqual({ claude: '#d97757', antigravity: '#6F3B63', grok: '#7C7C82', mistral: '#FB510E', openrouter: '#C9FF01' });
    for (const css of [tokens, mobileTokens]) {
      expect(css).toContain('#6F3B63');
      expect(css).toContain('#7C7C82');
      expect(css).toContain('#FB510E');
      expect(css).toContain('#C9FF01');
    }
    for (const css of [desktopCss, mobileCss]) {
      expect(css).toContain('var(--agent-antigravity)');
      expect(css).toContain('var(--agent-grok)');
      expect(css).toContain('var(--agent-mistral)');
      expect(css).toContain('var(--agent-openrouter)');
    }
  });

  it('keeps the gray readable on ink and on light grounds', () => {
    for (const bg of [...ink, ...light]) expect(contrast(PROVIDER_MARK_COLORS.grok, bg), bg).toBeGreaterThanOrEqual(3);
    // The chosen neutral is mid-range, not a near-black or near-white that only works on one side.
    expect(Math.min(...ink.map((bg) => contrast(PROVIDER_MARK_COLORS.grok, bg)))).toBeGreaterThanOrEqual(3);
    expect(Math.min(...light.map((bg) => contrast(PROVIDER_MARK_COLORS.grok, bg)))).toBeGreaterThanOrEqual(3);
  });

  it('outlines the deep mauve on ink and the bright lime on light grounds, without changing the hue', () => {
    // The requested mauve alone is below 3:1 on every dark surface; the ivory contour supplies the edge.
    expect(contrast(PROVIDER_MARK_COLORS.antigravity, '#0c0c0e')).toBeLessThan(3);
    expect(contrast('#f2f1ee', '#0c0c0e')).toBeGreaterThan(10);
    // Lime (and orange on the lightest tone) are below 3:1 on light grounds; a dark contour supplies the edge.
    expect(contrast(PROVIDER_MARK_COLORS.openrouter, '#f2f1ee')).toBeLessThan(2);
    expect(contrast(PROVIDER_MARK_COLORS.mistral, '#f2f1ee')).toBeLessThan(3);
    expect(contrast('#0a0a0b', '#f2f1ee')).toBeGreaterThan(10);

    for (const css of [desktopCss, mobileCss]) {
      expect(css).toMatch(/\.(?:provider-mark|pmark)\[data-provider='antigravity'\]\s*\{[\s\S]*?color: var\(--agent-antigravity\)[\s\S]*?stroke: var\(--agent-contour-light\)/);
      expect(css).toMatch(/\[data-provider='mistral'\],[\s\S]*?\[data-provider='openrouter'\]\s*\{[\s\S]*?stroke: var\(--agent-contour-dark\)/);
      expect(css).toContain('paint-order: stroke fill');
    }
  });

  it('shows OpenRouter as its own mark, including separate OpenRouter sessions', () => {
    expect(isOpenRouterModel('opencode', { id: 'openrouter/a/model', group: 'OpenRouter' })).toBe(true);
    expect(isOpenRouterModel('opencode', { id: 'openrouter/a/model' })).toBe(true);
    expect(isOpenRouterModel('opencode', { id: 'openai/model', group: 'OpenAI' })).toBe(false);
    expect(isOpenRouterModel('claude', { id: 'openrouter/a/model', group: 'OpenRouter' })).toBe(false);
    expect(markProviderFor('opencode', { id: 'openrouter/a/model', group: 'OpenRouter' })).toBe('openrouter');
    expect(markProviderFor('opencode', { id: 'opencode/model' })).toBe('opencode');

    const logo = read('src/art/Logo.tsx');
    const mobileMarks = read('mobile/src/ui/marks.tsx');
    for (const src of [logo, mobileMarks]) expect(src).toContain("provider === 'openrouter'");
    expect(read('src/features/composer/Phrase.tsx')).toContain('markProviderFor(provider, m)');
    expect(read('src/features/settings/Models.tsx')).toContain("provider=\"openrouter\"");
    expect(read('src/features/connect/Connect.tsx')).toContain("provider === 'openrouter'");
    expect(read('server/providers/openrouter.ts')).toContain("override readonly id = 'openrouter'");
    expect(read('mobile/src/screens/Setup.tsx')).toContain('markProviderFor');
  });
});
