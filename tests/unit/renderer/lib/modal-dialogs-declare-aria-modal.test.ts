// T-070 follow-up (M-2): the guard only sees dialogs marked aria-modal="true". A source scan over src/renderer/**/*.tsx fails when
// a new role="dialog" / role="alertdialog" element is added without it, so a new dialog cannot silently let shortcuts through.
// Blind spots (the scan is textual, the e2e shortcuts spec covers the rest): `<dialog>` elements, `role={expr}`, dialogs outside
// src/renderer, a dialog that stays mounted while hidden (it would block shortcuts for good; only the e2e `toHaveCount(0)` after
// Escape covers About / Export / Relink), and a role="dialog" written inside a string or comment (counted as a tag, false red only).
import { describe, expect, it } from 'vitest';
import { rendererSource, rendererSources } from './renderer-sources';

/** `<path>: <attribute that identifies the tag>`: dialogs that are exempt because a parent modal is already open. Add only with a reason. */
const ALLOWLIST = {
  // The overwrite confirmation is nested inside the Export dialog (aria-modal), so the guard is already on while it shows.
  'features/export/ExportDialog.tsx': 'data-testid="export-overwrite"',
} as const;

/** Every opening tag that carries role="dialog" or role="alertdialog": from the previous `<` to the first `>` that is not the `>` of `=>`. */
function dialogTags(source: string): string[] {
  const tags: string[] = [];
  for (const m of source.matchAll(/role="(?:alert)?dialog"/g)) {
    const start = source.lastIndexOf('<', m.index);
    let end = m.index;
    while (end < source.length && !(source[end] === '>' && source[end - 1] !== '=')) end += 1;
    tags.push(source.slice(start, end + 1));
  }
  return tags;
}
const isModal = (tag: string): boolean => tag.includes('aria-modal="true"');

const found = Object.entries(rendererSources)
  .filter(([rel]) => rel.endsWith('.tsx'))
  .flatMap(([rel, text]) => dialogTags(text).map((tag) => ({ rel, tag })));
const allowed = (rel: string, tag: string): boolean => Object.entries(ALLOWLIST).some(([file, marker]) => file === rel && tag.includes(marker));

describe('dialogTags (detector)', () => {
  it('test_dialogTags_arrow_function_inside_the_tag_does_not_cut_it_short', () => {
    // Arrange
    const src = '<section role="dialog" onKeyDown={(e) => e.key === "Escape" && close()} aria-modal="true">x</section>';
    // Act
    const [tag] = dialogTags(src);
    // Assert
    expect(tag).toContain('aria-modal="true"');
  });

  it('test_dialogTags_aria_modal_false_or_missing_is_not_modal', () => {
    // Arrange
    const src = '<div role="alertdialog" aria-modal={false}></div><div role="dialog" className="x"></div>';
    // Act
    const tags = dialogTags(src);
    // Assert
    expect(tags).toHaveLength(2);
    expect(tags.map(isModal)).toEqual([false, false]);
  });
});

describe('every dialog is aria-modal (what the shortcut guard relies on)', () => {
  it('test_dialogScan_finds_the_dialogs_of_the_app_not_zero', () => {
    // Arrange / Act: 7 modals (About, Export, Relink, New project, close guard, recovery, start screen) + 1 allowlisted overwrite prompt
    const modals = found.filter((f) => isModal(f.tag));
    // Assert
    expect(modals.length).toBeGreaterThanOrEqual(7);
    expect(found.length).toBeGreaterThanOrEqual(8);
  });

  it('test_dialogScan_every_role_dialog_has_literal_aria_modal_true_or_is_allowlisted', () => {
    // Arrange / Act
    const offenders = found.filter((f) => !isModal(f.tag) && !allowed(f.rel, f.tag)).map((f) => `${f.rel}: ${f.tag.slice(0, 80)}`);
    // Assert
    expect(offenders).toEqual([]);
  });

  it('test_dialogScan_allowlisted_overwrite_prompt_still_exists_and_is_nested_in_a_modal', () => {
    // Arrange
    const rel = 'features/export/ExportDialog.tsx';
    const marker = ALLOWLIST[rel];
    const source = rendererSource(rel);
    // Act
    const entry = found.find((f) => f.rel === rel && f.tag.includes(marker));
    const modalAt = source.indexOf('aria-modal="true"');
    // Assert: a stale allowlist entry (the prompt was renamed or removed) fails here instead of staying exempt for nothing
    expect(entry).toBeDefined();
    expect(entry?.tag).toContain('role="alertdialog"');
    expect(modalAt).toBeGreaterThan(-1);
    expect(source.indexOf(marker)).toBeGreaterThan(modalAt);
  });
});
