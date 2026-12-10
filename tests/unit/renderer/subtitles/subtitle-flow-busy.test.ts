// Import/export while one is already running (UI review M6) and where a notice belongs (H1), with a fake window.api and the real store.
import { describe, expect, it } from 'vitest';
import type { Result } from '@shared/ipc-contract';
import { imported, setup } from './subtitle-flow-harness';

/** A dialog answer the test releases when it wants. */
function gated(answer: Result<unknown>) {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => (release = resolve));
  return { reply: async () => (await gate, answer), release };
}

describe('subtitleFlow busy', () => {
  it('test_subtitleFlow_second_import_click_while_the_first_runs_opens_no_second_dialog', async () => {
    // Arrange: the open dialog is still showing
    const dialog = gated({ ok: true, data: { path: '/tmp/a.srt' } });
    const t = setup({ reply: { 'dialog:openSubtitle': dialog.reply, ...imported(3) } });
    const first = t.flow.importSrt();
    // Act: a second click on "Nhập SRT", and on "Xuất SRT"
    await t.flow.importSrt();
    await t.flow.exportSrt();
    dialog.release();
    await first;
    // Assert: one dialog, one import; busy went 'import' then back to null
    expect(t.calls.map(([c]) => c)).toEqual(['dialog:openSubtitle', 'subtitle:importSrt']);
    expect(t.busy).toEqual(['import', null]);
    expect(t.store.getState().project?.subtitleCues).toHaveLength(3);
  });

  it('test_subtitleFlow_busy_ends_even_when_the_bridge_fails_or_the_dialog_is_cancelled', async () => {
    // Arrange
    const failing = setup({ reply: { 'dialog:saveExport': () => { throw new Error('bridge'); } } });
    const cancelled = setup({ reply: { 'dialog:openSubtitle': { ok: true, data: { path: null } } } });
    failing.store.apply({ label: 'cue', run: (d) => void d.subtitleCues.push({ id: 'c1', trackId: failing.sub0.id, startUs: 0, endUs: 1_000_000, text: 'a' }) });
    // Act
    await failing.flow.exportSrt();
    await cancelled.flow.importSrt();
    // Assert: the next click works again
    expect(failing.busy).toEqual(['export', null]);
    expect(cancelled.busy).toEqual(['import', null]);
  });

  it('test_subtitleFlow_notices_carry_the_project_and_track_they_belong_to', async () => {
    // Arrange
    const t = setup({ reply: imported(2) });
    // Act
    await t.flow.importSrt();
    // Assert: the import result belongs to S0 of this project, as an import/export result
    expect(t.scoped.at(-1)).toMatchObject({ key: 'subtitles.import.done', scope: { projectId: t.project.id, trackId: t.sub0.id }, source: 'io' });
  });

  it('test_subtitleFlow_addCue_returns_the_new_cue_id_for_the_focus', () => {
    // Arrange
    const t = setup();
    // Act
    const id = t.flow.addCue('Phụ đề mới');
    // Assert
    expect(id).toBe(t.store.getState().project?.subtitleCues[0]?.id);
    expect(setup({ project: { ...t.project, tracks: [] } }).flow.addCue('x')).toBeNull();
  });
});
