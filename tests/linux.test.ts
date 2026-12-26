import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir, type NetworkInterfaceInfo } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { linuxOnMains } from '../electron/linux-power';
import { findAccountFolders } from '../server/accounts/folders';
import { changedFiles } from '../server/core/move-context';
import type { ToolItem } from '../shared/protocol';
import { relPath } from '../src/lib/format';
import { gateKey } from '../server/core/auth-gate';
import { removeEmptyChatFolder } from '../server/core/chats';
import { resetLine } from '../server/providers/claude';
import { codexTarget } from '../server/providers/codex-rpc';
import { DeviceService } from '../server/services/device';
import { lanAddresses } from '../server/services/phone';
import { shellFor } from '../server/services/term';
import { assetName } from '../server/services/update';
import { fixPathFromLoginShell, linuxShell } from '../server/util/login-env';
import { pathKey, setPathPlatform } from '../src/lib/path-key';

describe.runIf(process.platform === 'linux')('Ubuntu desktop', () => {
  let home: string;
  beforeEach(() => {
    home = mkdtempSync(path.join(tmpdir(), 'sable-linux-'));
    setPathPlatform('linux');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    setPathPlatform('');
    rmSync(home, { recursive: true, force: true });
  });

  it('distinguishes names, separators and the root on the computer that owns the files', () => {
    expect(pathKey('/Repo/')).toBe('/Repo');
    expect(pathKey('/repo')).not.toBe(pathKey('/Repo'));
    expect(pathKey('/a\\b')).not.toBe(pathKey('/a/b'));
    expect(pathKey('/')).toBe('/');
    expect(relPath('/Repo/Readme', '/repo')).toBe('/Repo/Readme');
    expect(relPath('/Repo/a\\b', '/Repo')).toBe('a\\b');
    const edits = ['/Repo/Readme', '/Repo/README', '/repo/Readme'].map(path =>
      ({ type: 'tool', kind: 'edit', status: 'done', detail: { path } }) as ToolItem);
    expect(changedFiles(edits, '/Repo')).toEqual(['Readme', 'README', '/repo/Readme']);
    setPathPlatform('win32');
    expect(pathKey('C:\\Repo\\')).toBe(pathKey('c:/repo'));
    setPathPlatform('darwin');
    expect(pathKey('/Repo/')).toBe(pathKey('/repo'));
  });

  it('keeps account discovery and sign-in locks separate', () => {
    const dirs = ['.claude-Work', '.claude-work'].map(n => path.join(home, n));
    for (const dir of dirs) {
      mkdirSync(dir);
      writeFileSync(path.join(dir, 'settings.json'), '{}');
    }
    expect(findAccountFolders('claude', home, [dirs[0]]).map(f => f.dir)).toEqual([dirs[1]]);
    expect(gateKey('claude', dirs[0])).not.toBe(gateKey('claude', dirs[1]));
  });

  it('does not remove an empty chat in a different parent', () => {
    const dir = path.join(home, 'Chats', 'one');
    mkdirSync(dir, { recursive: true });
    expect(removeEmptyChatFolder(path.join(home, 'chats'), dir)).toBe(false);
    expect(removeEmptyChatFolder(path.dirname(dir), dir)).toBe(true);
  });

  it('imports a login PATH once and keeps only absolute entries', async () => {
    const env = { SHELL: './sh', PATH: '.:/bin:/usr/bin' };
    const ask = vi.fn(async () => '/home/me/.nvm/bin:./bin:/usr/bin');
    await fixPathFromLoginShell({ platform: 'linux', home: '/home/me', env, ask, exists: () => true });
    expect(ask).toHaveBeenCalledWith('/bin/bash');
    expect(env.SHELL).toBe('/bin/bash');
    const dirs = env.PATH.split(':');
    expect(dirs.slice(0, 3)).toEqual(['/home/me/.nvm/bin', '/usr/bin', '/bin']);
    expect(dirs).toEqual(expect.arrayContaining(['/snap/bin', '/home/me/.opencode/bin', '/home/me/.local/share/pnpm']));
    expect(dirs).not.toContain('/opt/homebrew/bin');
    expect(linuxShell('/missing', () => false)).toBe('/bin/sh');
    vi.stubEnv('SHELL', '/bin/bash');
    expect(shellFor('echo "$PATH"')).toEqual({ cmd: '/bin/bash', args: ['-c', 'echo "$PATH"'] });
  });

  it('quotes the reset command for this account, even with apostrophes', () => {
    expect(resetLine('/opt/Sable Beta/claude', "/home/me/team's config"))
      .toBe("CLAUDE_CONFIG_DIR='/home/me/team'\\''s config' '/opt/Sable Beta/claude' \"/limit-reset\"");
  });

  it('keeps OS installation manual and selects the Linux Codex package', () => {
    expect(assetName('1.0.0')).toBeNull();
    expect(codexTarget('linux', 'x64')).toMatchObject({ pkg: 'codex-linux-x64', exe: 'codex' });
  });

  it('finds executable Android tools on PATH when SDK tools cannot be run', () => {
    const tools = path.join(home, 'tools');
    mkdirSync(tools);
    mkdirSync(path.join(home, 'platform-tools'));
    writeFileSync(path.join(home, 'platform-tools', 'adb'), '', { mode: 0o644 });
    for (const name of ['adb', 'emulator']) writeFileSync(path.join(tools, name), '', { mode: 0o755 });
    vi.stubEnv('PATH', './tools:' + tools);
    const device = new DeviceService({ sdk: home });
    expect(device.adbPath).toBe(path.join(tools, 'adb'));
    expect(device.emulatorPath).toBe(path.join(tools, 'emulator'));
  });

  it('does not fill the phone pairing link with container addresses', () => {
    const nic = (address: string) => [{ address, family: 'IPv4', internal: false } as NetworkInterfaceInfo];
    expect(lanAddresses({
      docker0: nic('172.17.0.1'), 'br-0123456789ab': nic('172.18.0.1'), virbr0: nic('192.168.122.1'),
      wlan0: nic('192.168.1.3'), tailscale0: nic('100.66.1.3'), en0: nic('169.254.0.5'),
    })).toEqual(['192.168.1.3', '100.66.1.3']);
  });

  it('distinguishes laptop, peripheral, USB-C and desktop power without a live device', async () => {
    const field = (name: string, key: string, value: string) => {
      mkdirSync(path.join(home, name), { recursive: true });
      writeFileSync(path.join(home, name, key), value + '\n');
    };
    expect(await linuxOnMains(home)).toBe(true);
    field('mouse', 'type', 'Battery');
    field('mouse', 'scope', 'Device');
    expect(await linuxOnMains(home)).toBe(true);
    field('BAT0', 'type', 'Battery');
    field('AC', 'type', 'USB_PD');
    field('AC', 'online', '0');
    expect(await linuxOnMains(home)).toBe(false);
    field('AC', 'online', '1');
    expect(await linuxOnMains(home)).toBe(true);
    expect(await linuxOnMains(path.join(home, 'missing'))).toBe(false);
  });
});
