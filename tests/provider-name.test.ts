import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(path.join(__dirname, '..', p), 'utf8').replace(/\r\n/g, '\n');
const desktopCss = read('src/styles/tokens.css');
const art = read('src/art/art.css');
const mobileBase = read('mobile/src/styles/base.css');
const look = read('src/art/backdrop-look.ts');
const home = read('src/features/home/Home.tsx');

describe('OpenCode name and field colours', () => {
  it('leaves the OpenCode name its original colour (no sand text tint)', () => {
    expect(desktopCss).not.toContain('--opencode-name');
    expect(mobileBase).not.toContain('--opencode-name');
    expect(art).not.toContain(".provider-name[data-provider='opencode']");
    expect(mobileBase).not.toContain(".provider-name[data-provider='opencode']");
  });

  it('puts the sand and the added provider hues on the animated field', () => {
    for (const src of [look, home]) {
      expect(src).toMatch(/opencode:\s*'sand'/);
      expect(src).toMatch(/antigravity:\s*'mauve'/);
      expect(src).toMatch(/grok:\s*'stone'/);
      expect(src).toMatch(/mistral:\s*'orange'/);
    }
    expect(look).toMatch(/openrouter:\s*'lime'/);
    expect(look).toMatch(/claude:\s*'ember'/);
    expect(look).toMatch(/codex:\s*'iris'/);
  });
});
