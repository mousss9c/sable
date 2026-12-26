import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

/** Power changes do not reliably emit Electron events on Linux. Ignore peripheral batteries.
 * A desktop with no system battery can stay awake. On a laptop require a known external supply. */
export async function linuxOnMains(root = '/sys/class/power_supply'): Promise<boolean> {
  try {
    let battery = false;
    for (const name of await readdir(root)) {
      const field = async (key: string) => (await readFile(path.join(root, name, key), 'utf8')).trim();
      const type = await field('type');
      if (await field('scope').catch(() => '') === 'Device') continue;
      if (type === 'Battery') {
        if (await field('present').catch(() => '1') !== '0') battery = true;
      } else if (/^(Mains|USB|Wireless)/.test(type) && await field('online').catch(() => '') === '1') return true;
    }
    return !battery;
  } catch {
    return false;
  }
}
