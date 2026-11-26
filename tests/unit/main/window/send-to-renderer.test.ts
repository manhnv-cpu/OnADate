// Re-audit R1-02: job and update events go to the main window only. A mutation that broadcasts to BrowserWindow.getAllWindows()
// must fail, so the electron module is replaced by a stand-in that knows two windows.
import { afterEach, describe, expect, it, vi } from 'vitest';

const send = (): { webContents: { send: ReturnType<typeof vi.fn>; isDestroyed(): boolean }; isDestroyed(): boolean } => ({ webContents: { send: vi.fn(), isDestroyed: () => false }, isDestroyed: () => false });
const main = send();
const other = send();
vi.mock('electron', () => ({ BrowserWindow: { getAllWindows: () => [other, main] } }));

afterEach(async () => {
  const { setMainWindow } = await import('../../../../src/main/window/main-window');
  setMainWindow(null);
  main.webContents.send.mockClear();
  other.webContents.send.mockClear();
});

describe('sendToRenderer', () => {
  it('test_sendToRenderer_delivers_to_the_main_window_only', async () => {
    // Arrange
    const { setMainWindow } = await import('../../../../src/main/window/main-window');
    const { sendToRenderer } = await import('../../../../src/main/window/send-to-renderer');
    setMainWindow(main as never);
    // Act
    sendToRenderer('job:done', { jobId: 'j', kind: 'proxy', result: {} });
    // Assert
    expect(main.webContents.send).toHaveBeenCalledTimes(1);
    expect(other.webContents.send).not.toHaveBeenCalled();
  });

  it('test_sendToRenderer_without_a_main_window_or_with_a_destroyed_one_sends_nothing_and_does_not_throw', async () => {
    // Arrange
    const { setMainWindow } = await import('../../../../src/main/window/main-window');
    const { sendToRenderer } = await import('../../../../src/main/window/send-to-renderer');
    // Act + Assert: no main window
    expect(() => sendToRenderer('job:done', { jobId: 'j', kind: 'proxy', result: {} })).not.toThrow();
    // Act + Assert: destroyed main window
    setMainWindow({ isDestroyed: () => true, webContents: { send: main.webContents.send, isDestroyed: () => false } } as never);
    expect(() => sendToRenderer('job:done', { jobId: 'j', kind: 'proxy', result: {} })).not.toThrow();
    expect(main.webContents.send).not.toHaveBeenCalled();
    expect(other.webContents.send).not.toHaveBeenCalled();
  });
});
