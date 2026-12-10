// Audit 2026-12-08 S-02/R-01 wiring (phase 14h step 8, planner Q3): src/main/index.ts runs the switch guard synchronously at module
// level, before app.setName and app.whenReady, and ends the process with app.exit(1), never app.quit() (before-quit can veto it).
// The real index.ts is evaluated against a recording electron mock. By default app.exit throws so evaluation stops where the process
// would; with exitThrows=false (the real case: exit is async) the ready/activate handlers must still do nothing (PM ruling on Q1).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Handler = () => unknown;
const state = vi.hoisted(() => ({ calls: [] as string[], isPackaged: false, exitThrows: true, ready: undefined as Handler | undefined, on: {} as Record<string, Handler> }));

// Review L3: mkdirSync is recorded, never real, so a refused 'ready' is proven by the calls log and no test creates a directory
vi.mock('node:fs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:fs')>()),
  mkdirSync: () => void state.calls.push('mkdirSync'),
}));

vi.mock('electron', () => {
  const record = (name: string) => (): void => void state.calls.push(name);
  return {
    app: {
      get isPackaged() {
        return state.isPackaged;
      },
      exit: (code: number) => {
        state.calls.push(`exit:${code}`);
        if (state.exitThrows) throw new Error('app.exit');
      },
      quit: record('quit'),
      setName: record('setName'),
      setPath: record('setPath'),
      getPath: () => '/nonexistent/beto-test',
      getName: () => 'BETO',
      on: (event: string, fn: Handler) => void (state.on[event] = fn),
      // A thenable that keeps the ready callback so a test can fire 'ready' itself
      whenReady: () => (state.calls.push('whenReady'), { then: (fn: Handler) => void (state.ready = fn) }),
    },
    protocol: { registerSchemesAsPrivileged: record('registerSchemes'), handle: record('protocol.handle') },
    BrowserWindow: class {
      static getAllWindows = (): unknown[] => [];
      constructor() {
        state.calls.push('new BrowserWindow');
      }
    },
    ipcMain: { handle: record('ipcMain.handle'), on: record('ipcMain.on') },
    // createMainWindow starts with the window's session; recording it shows a window was on its way
    session: { fromPartition: () => (state.calls.push('session.fromPartition'), {}) },
    dialog: {},
    shell: {},
    net: {},
  };
});

describe('startupSwitchGuard wiring in src/main/index.ts', () => {
  const argv = process.argv;
  const listeners = { unhandledRejection: process.listeners('unhandledRejection'), uncaughtException: process.listeners('uncaughtException') };
  const written: string[] = [];

  beforeEach(() => {
    vi.resetModules();
    state.calls = [];
    state.exitThrows = true;
    state.ready = undefined;
    state.on = {};
    written.length = 0;
    vi.spyOn(process.stderr, 'write').mockImplementation((chunk: string | Uint8Array) => (written.push(String(chunk)), true));
  });
  afterEach(() => {
    process.argv = argv;
    vi.restoreAllMocks();
    // index.ts registers process-level handlers when it runs to the end; drop the ones this file added
    for (const l of process.listeners('unhandledRejection')) if (!listeners.unhandledRejection.includes(l)) process.off('unhandledRejection', l);
    for (const l of process.listeners('uncaughtException')) if (!listeners.uncaughtException.includes(l)) process.off('uncaughtException', l);
  });

  it('test_startupSwitchGuard_wiring_packaged_with_switch_exits_1_before_setName_and_whenReady', async () => {
    // Arrange
    state.isPackaged = true;
    process.argv = ['/Applications/BETO.app/Contents/MacOS/BETO', '--renderer-cmd-prefix=/usr/bin/true'];
    // Act
    const loaded = import('../../../src/main/index');
    // Assert: exit(1) is the first electron call, nothing after it ran, and stderr names the switch (not its value)
    await expect(loaded).rejects.toThrow('app.exit');
    expect(state.calls).toEqual(['exit:1']);
    expect(written.join('')).toContain('--renderer-cmd-prefix');
    expect(written.join('')).not.toContain('/usr/bin/true');
  });

  it('test_startupSwitchGuard_wiring_packaged_with_switch_and_async_exit_ready_and_activate_do_nothing', async () => {
    // Arrange: app.exit returns (exit is async in Electron), so the rest of index.ts still evaluates and could see 'ready'/'activate'
    state.isPackaged = true;
    state.exitThrows = false;
    process.argv = ['/Applications/BETO.app/Contents/MacOS/BETO', '--remote-debugging-port=9222'];
    await import('../../../src/main/index');
    const beforeReady = [...state.calls];
    const errors: unknown[] = [];
    // Act: fire activate, then ready, as Electron could before the exit takes effect
    try {
      await state.on.activate?.();
      await state.ready?.();
    } catch (err) {
      errors.push(err);
    }
    // Assert: exit(1) was asked for; no window, protocol handler or IPC handler appeared, before or after the events
    expect(beforeReady).toContain('exit:1');
    expect(state.ready).toBeTypeOf('function');
    expect(state.calls).toEqual(beforeReady);
    expect(state.calls.filter((c) => /BrowserWindow|session|protocol\.handle|ipcMain|mkdirSync/.test(c))).toEqual([]);
    expect(errors).toEqual([]);
  });

  it('test_startupSwitchGuard_wiring_stderr_write_throws_still_exits_1', async () => {
    // Arrange: review L2, a failing stderr must not turn the refusal into a normal start (fail closed)
    state.isPackaged = true;
    process.argv = ['/Applications/BETO.app/Contents/MacOS/BETO', '--gpu-launcher=/tmp/x'];
    vi.spyOn(process.stderr, 'write').mockImplementation(() => {
      throw new Error('EPIPE');
    });
    // Act
    const loaded = import('../../../src/main/index');
    // Assert
    await expect(loaded).rejects.toThrow();
    expect(state.calls).toEqual(['exit:1']);
  });

  it('test_startupSwitchGuard_wiring_packaged_psn_only_starts_normally', async () => {
    // Arrange
    state.isPackaged = true;
    process.argv = ['/Applications/BETO.app/Contents/MacOS/BETO', '-psn_0_123'];
    // Act
    await import('../../../src/main/index');
    // Assert
    expect(state.calls).not.toContain('exit:1');
    expect(state.calls.slice(0, 1)).toEqual(['setName']);
    expect(state.calls).toContain('whenReady');
  });

  it('test_startupSwitchGuard_wiring_unpackaged_with_switches_starts_normally', async () => {
    // Arrange: the dev build and the unpackaged e2e launch keep every switch
    state.isPackaged = false;
    process.argv = ['/x/electron', '/x/out/main/index.js', '--remote-debugging-port=9222', '--foo'];
    // Act
    await import('../../../src/main/index');
    // Assert
    expect(state.calls).not.toContain('exit:1');
    expect(state.calls).not.toContain('quit');
    expect(state.calls).toContain('whenReady');
  });
});
