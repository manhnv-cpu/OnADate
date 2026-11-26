// D1 (owner Q3): quitting while an export runs asks in a native dialog owned by main; "continue" vetoes the quit, "quit" cancels jobs at will-quit.
import { describe, expect, it, vi } from 'vitest';
import { installExportQuitGuard } from '../../../../src/main/export/export-quit-guard';

function setup(opts: { running: boolean; answers: number[]; locale?: 'vi' | 'en' }) {
  let listener: ((e: { preventDefault(): void }) => void) | undefined;
  const app = { on: vi.fn((_ev: 'before-quit', l: (e: { preventDefault(): void }) => void) => void (listener = l)), quit: vi.fn() };
  const answers = [...opts.answers];
  const showMessageBox = vi.fn(async (_o: { message: string; buttons: string[] }) => ({ response: answers.shift() ?? 0 }));
  installExportQuitGuard(app, { hasRunningExport: () => opts.running, showMessageBox, locale: () => opts.locale ?? 'en' });
  const quit = (): { prevented: boolean } => {
    const e = { prevented: false, preventDefault() { this.prevented = true; } };
    listener?.(e);
    return e;
  };
  return { app, showMessageBox, quit };
}

describe('exportQuitGuard', () => {
  it('test_exportQuitGuard_no_export_running_lets_the_app_quit_without_a_dialog', () => {
    // Arrange
    const t = setup({ running: false, answers: [] });
    // Act
    const e = t.quit();
    // Assert
    expect(e.prevented).toBe(false);
    expect(t.showMessageBox).not.toHaveBeenCalled();
  });

  it('test_exportQuitGuard_continue_keeps_the_app_alive_and_does_not_quit_again', async () => {
    // Arrange: button 0 = continue
    const t = setup({ running: true, answers: [0] });
    // Act
    const e = t.quit();
    await vi.waitFor(() => expect(t.showMessageBox).toHaveBeenCalledTimes(1));
    await Promise.resolve();
    // Assert
    expect(e.prevented).toBe(true);
    expect(t.app.quit).not.toHaveBeenCalled();
  });

  it('test_exportQuitGuard_quit_choice_vetoes_now_then_quits_and_the_next_before_quit_passes', async () => {
    // Arrange: button 1 = cancel the export and quit
    const t = setup({ running: true, answers: [1] });
    // Act
    const first = t.quit();
    await vi.waitFor(() => expect(t.app.quit).toHaveBeenCalledTimes(1));
    const second = t.quit();
    // Assert
    expect(first.prevented).toBe(true);
    expect(second.prevented).toBe(false);
    expect(t.showMessageBox).toHaveBeenCalledTimes(1);
  });

  it('test_exportQuitGuard_second_quit_while_the_dialog_is_open_opens_no_second_dialog', async () => {
    // Arrange: the dialog stays open until the test answers
    let answer: (r: { response: number }) => void = () => undefined;
    let listener: ((e: { preventDefault(): void }) => void) | undefined;
    const app = { on: (_ev: 'before-quit', l: (e: { preventDefault(): void }) => void) => void (listener = l), quit: vi.fn() };
    const showMessageBox = vi.fn(() => new Promise<{ response: number }>((resolve) => void (answer = resolve)));
    installExportQuitGuard(app, { hasRunningExport: () => true, showMessageBox, locale: () => 'en' });
    // Act
    const e1 = { prevented: false, preventDefault() { this.prevented = true; } };
    const e2 = { prevented: false, preventDefault() { this.prevented = true; } };
    listener?.(e1);
    listener?.(e2);
    answer({ response: 0 });
    await Promise.resolve();
    // Assert
    expect(showMessageBox).toHaveBeenCalledTimes(1);
    expect(e1.prevented && e2.prevented).toBe(true);
  });

  it('test_exportQuitGuard_dialog_failure_keeps_the_app_alive_and_asks_again_next_time', async () => {
    // Arrange
    let calls = 0;
    let listener: ((e: { preventDefault(): void }) => void) | undefined;
    const app = { on: (_ev: 'before-quit', l: (e: { preventDefault(): void }) => void) => void (listener = l), quit: vi.fn() };
    const showMessageBox = vi.fn(async () => {
      calls += 1;
      if (calls === 1) throw new Error('no window');
      return { response: 0 };
    });
    installExportQuitGuard(app, { hasRunningExport: () => true, showMessageBox, locale: () => 'en' });
    // Act
    listener?.({ preventDefault: () => undefined });
    await vi.waitFor(() => expect(calls).toBe(1));
    await new Promise((resolve) => setTimeout(resolve, 0)); // let the failed dialog's promise chain settle
    listener?.({ preventDefault: () => undefined });
    // Assert
    await vi.waitFor(() => expect(showMessageBox).toHaveBeenCalledTimes(2));
    expect(app.quit).not.toHaveBeenCalled();
  });

  it('test_exportQuitGuard_texts_follow_the_locale', async () => {
    // Arrange + Act
    const vi_ = setup({ running: true, answers: [0], locale: 'vi' });
    vi_.quit();
    const en = setup({ running: true, answers: [0], locale: 'en' });
    en.quit();
    // Assert
    await vi.waitFor(() => expect(vi_.showMessageBox).toHaveBeenCalled());
    const viOpts = vi_.showMessageBox.mock.calls[0]?.[0];
    const enOpts = en.showMessageBox.mock.calls[0]?.[0];
    expect(viOpts?.buttons).toEqual(['Tiếp tục xuất', 'Huỷ xuất và thoát']);
    expect(enOpts?.buttons).toEqual(['Keep exporting', 'Cancel export and quit']);
  });
});
