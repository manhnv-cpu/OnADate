// P14h fix round 1 (M2): the saved language is resolved BEFORE the first render (main.tsx). Any failure, or a settings:get that
// does not answer within LOCALE_TIMEOUT_MS, gives 'vi' so a hung IPC can never leave a blank window.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppSettings } from '../../../../src/shared/project/project-types';
import { LOCALE_TIMEOUT_MS, loadSavedLocale } from '../../../../src/renderer/features/settings/saved-locale';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const settings = (locale: AppSettings['locale']) => ({ ok: true as const, data: { schemaVersion: 1 as const, locale, cacheLimitBytes: 1, autosaveIntervalSec: 20, defaultQuality: 1 as const } });
const failure = { ok: false as const, error: { code: 'IO_PERMISSION_DENIED' as const, message: 'x', retryable: false } };

describe('loadSavedLocale', () => {
  it('test_savedLocale_returns_the_stored_language_and_leaves_no_timer', async () => {
    // Arrange + Act
    const en = await loadSavedLocale(() => Promise.resolve(settings('en')));
    // Assert
    expect(en).toBe('en');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('test_savedLocale_error_result_or_rejection_falls_back_to_vi', async () => {
    // Arrange + Act + Assert
    expect(await loadSavedLocale(() => Promise.resolve(failure))).toBe('vi');
    expect(await loadSavedLocale(() => Promise.reject(new Error('bridge down')))).toBe('vi');
    expect(await loadSavedLocale(() => { throw new Error('sync throw'); })).toBe('vi');
  });

  it('test_savedLocale_hung_settings_get_falls_back_to_vi_after_the_timeout_and_a_late_answer_is_ignored', async () => {
    // Arrange: an answer that arrives only at 5 s
    let answer = (): void => undefined;
    const late = new Promise<ReturnType<typeof settings>>((resolve) => void (answer = () => resolve(settings('en'))));
    // Act
    const pending = loadSavedLocale(() => late);
    await vi.advanceTimersByTimeAsync(LOCALE_TIMEOUT_MS - 1);
    let settled = false;
    void pending.then(() => void (settled = true));
    await vi.advanceTimersByTimeAsync(0);
    expect(settled).toBe(false); // still waiting 1 ms before the limit
    await vi.advanceTimersByTimeAsync(1);
    answer();
    // Assert
    expect(LOCALE_TIMEOUT_MS).toBe(1500);
    expect(await pending).toBe('vi');
  });
});
