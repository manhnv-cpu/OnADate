// T-071: a modal keeps Tab inside itself and hands focus back to the button that opened it. nextFocusIndex is the pure part of
// that (which of the dialog's focusable elements gets focus next); the scan makes sure no aria-modal dialog skips the hook.
import { describe, expect, it } from 'vitest';
import { FOCUSABLE_SELECTOR, nextFocusIndex } from '../../../../src/renderer/lib/use-modal-focus';
import { rendererSources } from './renderer-sources';

describe('nextFocusIndex', () => {
  it('test_nextFocusIndex_tab_on_last_wraps_to_first', () => {
    // Arrange / Act
    const next = nextFocusIndex(3, 2, false);
    // Assert
    expect(next).toBe(0);
  });

  it('test_nextFocusIndex_shift_tab_on_first_wraps_to_last', () => {
    // Arrange / Act
    const next = nextFocusIndex(3, 0, true);
    // Assert
    expect(next).toBe(2);
  });

  it('test_nextFocusIndex_focus_outside_goes_to_first_or_last', () => {
    // Arrange / Act
    const forwards = nextFocusIndex(3, -1, false);
    const backwards = nextFocusIndex(3, -1, true);
    // Assert
    expect(forwards).toBe(0);
    expect(backwards).toBe(2);
  });

  it('test_nextFocusIndex_in_the_middle_follows_the_browser_order', () => {
    // Arrange / Act / Assert
    expect(nextFocusIndex(3, 0, false)).toBe(1);
    expect(nextFocusIndex(3, 2, true)).toBe(1);
  });

  it('test_nextFocusIndex_no_focusable_element_returns_minus_one', () => {
    // Arrange / Act / Assert
    expect(nextFocusIndex(0, -1, false)).toBe(-1);
    expect(nextFocusIndex(0, -1, true)).toBe(-1);
  });
});

describe('FOCUSABLE_SELECTOR', () => {
  it('test_focusableSelector_skips_disabled_controls_and_tabindex_minus_one', () => {
    // Arrange / Act / Assert
    expect(FOCUSABLE_SELECTOR).toContain('button:not([disabled])');
    expect(FOCUSABLE_SELECTOR).toContain('[tabindex]:not([tabindex="-1"])');
  });
});

/** `useModalFocus(` or `useModalFocus<HTMLElement>(`: the call, not the import. */
const CALLS_HOOK = /useModalFocus(<[^>()]*>)?\(/;

describe('every aria-modal dialog uses the hook', () => {
  it('test_modalFocus_every_aria_modal_dialog_file_uses_useModalFocus', () => {
    // Arrange: the two helpers in lib/ only mention aria-modal in comments and a selector; they are not dialogs
    const files = Object.entries(rendererSources).filter(([rel, text]) => text.includes('aria-modal="true"') && !rel.startsWith('lib/'));
    // Act
    const offenders = files.filter(([, text]) => !CALLS_HOOK.test(text)).map(([rel]) => rel);
    // Assert
    expect(files.length).toBeGreaterThanOrEqual(6);
    expect(offenders).toEqual([]);
  });
});
