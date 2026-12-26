import { spawn, ChildProcess } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openDetached, signalOwned, spawnOwned } from '../server/util/proc';

vi.mock('node:child_process', async original => ({ ...await original<object>(), spawn: vi.fn() }));

describe.runIf(process.platform === 'linux')('Linux child processes', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('signals only groups it created, and skips exited processes', () => {
    const send = vi.spyOn(process, 'kill').mockReturnValue(true);
    const fake = () => ({ pid: 4321, exitCode: null, signalCode: null, kill: vi.fn() }) as unknown as ChildProcess;
    vi.mocked(spawn).mockReturnValueOnce(Object.assign(Object.create(ChildProcess.prototype), fake()));
    const owned = spawnOwned('codex', ['app-server'], {});
    expect(spawn).toHaveBeenCalledWith('codex', ['app-server'], { detached: true });
    signalOwned(owned, 'SIGTERM');
    expect(send).toHaveBeenCalledWith(-4321, 'SIGTERM');
    vi.mocked(spawn).mockReturnValueOnce(fake());
    const other = spawnOwned('fake', [], {});
    signalOwned(other, 'SIGTERM');
    expect(other.kill).toHaveBeenCalledWith('SIGTERM');
    Object.assign(owned, { exitCode: 0 });
    signalOwned(owned, 'SIGKILL');
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('reports an asynchronous xdg-open failure without a shell or a real launch', async () => {
    const child = new EventEmitter();
    vi.mocked(spawn).mockReturnValueOnce(child as ChildProcess);
    const result = openDetached('xdg-open', ['/a b']);
    child.emit('error', new Error('ENOENT'));
    await expect(result).rejects.toThrow('ENOENT');
    expect(spawn).toHaveBeenCalledWith('xdg-open', ['/a b'], expect.objectContaining({ detached: true, stdio: 'ignore' }));
  });
});
