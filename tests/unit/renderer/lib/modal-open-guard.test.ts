import { describe, expect, it } from 'vitest';
import { MODAL_SELECTOR, isModalOpen } from '../../../../src/renderer/lib/modal-open-guard';
import { rendererSource as read } from './renderer-sources';

/** Comments removed, so a word in a doc comment cannot stand in for the call. */
const code = (rel: string): string => read(rel).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

/** The three global keydown hooks (T-070). A fourth one must be added here, or it is unguarded. */
const HOOKS = ['features/timeline/use-timeline-keys.ts', 'features/preview/use-transport-keys.ts', 'features/project/use-project-shortcuts.ts'];

/** A root that answers a querySelector with a canned element (or none) and remembers what it was asked. */
const fakeRoot = (found: boolean) => {
  const asked: string[] = [];
  return {
    asked,
    querySelector(selector: string): unknown {
      asked.push(selector);
      return found ? { tagName: 'DIV' } : null;
    },
  };
};

describe('modal open guard', () => {
  it('test_modalGuard_dialog_in_dom_reports_open', () => {
    // Arrange
    const root = fakeRoot(true);
    // Act
    const open = isModalOpen(root);
    // Assert
    expect(open).toBe(true);
  });

  it('test_modalGuard_no_dialog_in_dom_reports_closed', () => {
    // Arrange
    const root = fakeRoot(false);
    // Act
    const open = isModalOpen(root);
    // Assert
    expect(open).toBe(false);
  });

  it('test_modalGuard_asks_for_exactly_the_aria_modal_selector_that_skips_the_start_screen', () => {
    // Arrange
    const root = fakeRoot(false);
    // Act
    isModalOpen(root);
    // Assert: the exact string, so a broader selector (e.g. one more `, [role="dialog"]`) fails here. Every dialog of the app sets
    // aria-modal; the start screen does too but Cmd+N / Cmd+O must keep working there.
    expect(root.asked).toEqual(['[aria-modal="true"]:not(.project-start)']);
    expect(MODAL_SELECTOR).toBe('[aria-modal="true"]:not(.project-start)');
  });

  it('test_modalGuard_class_the_selector_skips_is_still_on_the_start_screen', () => {
    // Arrange: the excluded class is read out of the selector, so the two cannot drift apart
    const excluded = /:not\(\.([\w-]+)\)/.exec(MODAL_SELECTOR)?.[1];
    // Act
    const startScreen = read('features/project/StartScreen.tsx');
    // Assert: renaming the class would make the start screen block Cmd+N / Cmd+O
    expect(excluded).toBe('project-start');
    expect(startScreen).toMatch(new RegExp(`className="${excluded}"[^>]*aria-modal="true"`));
  });
});

describe('global key hooks call the modal guard', () => {
  it.each(HOOKS)('test_keyHooks_%s_asks_isModalOpen_before_any_preventDefault', (hook) => {
    // Arrange
    const source = code(hook);
    // Act
    const guardAt = source.indexOf('isModalOpen()');
    const preventAt = source.indexOf('preventDefault');
    // Assert: imported from the shared guard, called (not only imported), returns early, and runs before the first preventDefault
    expect(source).toContain("from '../../lib/modal-open-guard'");
    expect(source).toMatch(/if \(isModalOpen\(\)[^)]*\) return;/);
    expect(guardAt).toBeGreaterThan(-1);
    expect(preventAt).toBeGreaterThan(-1);
    expect(guardAt).toBeLessThan(preventAt);
  });
});
