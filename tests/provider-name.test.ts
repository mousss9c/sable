import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(path.join(__dirname, '..', p), 'utf8').replace(/\r\n/g, '\n');
const tokens = read('src/styles/tokens.css');
const art = read('src/art/art.css');
const mobileBase = read('mobile/src/styles/base.css');

function token(name: string, css = tokens): string {
  const m = new RegExp(`\\n\\s*${name}:\\s*(#[0-9a-f]{6});`).exec(css);
  expect(m, `token ${name}`).not.toBeNull();
  return m![1];
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe('the OpenCode name tint', () => {
  it('is the sand colour #d9c3a0, readable on every dark surface', () => {
    const sand = token('--opencode-name');
    expect(sand).toBe('#d9c3a0');
    for (const bg of ['--bg', '--sheet', '--shell', '--panel-3']) {
      expect(contrast(sand, token(bg))).toBeGreaterThanOrEqual(7);
    }
  });

  it('colours only the name, never the mark or the light palette', () => {
    expect(art).toContain('.provider-name[data-provider=\'opencode\']');
    expect(art).not.toContain('.provider-mark[data-provider=\'opencode\']');
    expect(read('src/features/home/Home.tsx')).toContain("opencode: 'mint'");
    expect(mobileBase).toContain("--opencode-name: #d9c3a0;");
    expect(mobileBase).toContain(".provider-name[data-provider='opencode']");
    expect(mobileBase).not.toContain(".pmark[data-provider='opencode']");
  });
});
