// getCursor() / markSaved(path, cursor): an edit made while a save is in flight must stay unsaved (P03 M1, T-024).
import { describe, expect, it } from 'vitest';
import { HISTORY_LIMIT, createProjectStore } from '../../../../src/renderer/state/project-store';
import { makeProject } from '../../../support/project-builder';

const rename = (name: string) => ({ label: `rename ${name}`, run: (d: { name: string }) => void (d.name = name) });
const FILE = '/tmp/saved.vproj.json';

function openStore() {
  const store = createProjectStore();
  store.load(makeProject({ name: 'base' }), '/tmp/a.vproj.json');
  return store;
}

describe('projectStore save cursor', () => {
  it('test_projectStore_markSaved_with_current_cursor_marks_clean_and_sets_path', () => {
    // Arrange
    const store = openStore();
    store.apply(rename('a'));
    const cursor = store.getCursor();
    // Act
    store.markSaved(FILE, cursor);
    // Assert
    expect(store.getState()).toMatchObject({ dirty: false, path: FILE });
  });

  it('test_projectStore_markSaved_after_edit_during_save_stays_dirty', () => {
    // Arrange: cursor read before the write, a second edit lands while main writes
    const store = openStore();
    store.apply(rename('a'));
    const cursor = store.getCursor();
    store.apply(rename('typed during the save'));
    // Act
    store.markSaved(FILE, cursor);
    // Assert
    expect(store.getState()).toMatchObject({ dirty: true, path: FILE, canUndo: true });
  });

  it('test_projectStore_markSaved_after_edit_during_save_undo_to_saved_position_reads_clean_and_past_it_dirty', () => {
    // Arrange
    const store = openStore();
    store.apply(rename('a'));
    const cursor = store.getCursor();
    store.apply(rename('b'));
    store.markSaved(FILE, cursor);
    // Act + Assert: back at the saved position the project equals the file
    store.undo();
    expect(store.getState().dirty).toBe(false);
    expect(store.getState().project?.name).toBe('a');
    store.undo();
    expect(store.getState().dirty).toBe(true);
    store.redo();
    store.redo();
    expect(store.getState().dirty).toBe(true);
  });

  it('test_projectStore_markSaved_two_edits_during_save_undo_once_is_still_dirty', () => {
    // Arrange: the reviewer's R1 case, with two unsaved edits so one undo cannot reach the saved position
    const store = openStore();
    store.apply(rename('a'));
    const cursor = store.getCursor();
    store.apply(rename('b'));
    store.apply(rename('c'));
    store.markSaved(FILE, cursor);
    // Act
    store.undo();
    // Assert
    expect(store.getState()).toMatchObject({ dirty: true });
    expect(store.getState().project?.name).toBe('b');
  });

  it('test_projectStore_markSaved_adds_no_history_entry', () => {
    const store = openStore();
    const cursor = store.getCursor();
    store.apply(rename('a'));
    store.markSaved(FILE, cursor);
    store.undo();
    expect(store.getState()).toMatchObject({ canUndo: false, dirty: false });
  });

  it('test_projectStore_markSaved_cursor_that_fell_off_history_limit_stays_dirty_through_undo', () => {
    // Arrange: saved position is trimmed away while the save is in flight
    const store = openStore();
    store.apply(rename('first'));
    const cursor = store.getCursor();
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) store.apply(rename(`n-${i}`));
    // Act
    store.markSaved(FILE, cursor);
    // Assert: unreachable position => dirty now and after undoing everything that is left
    expect(store.getState().dirty).toBe(true);
    while (store.getState().canUndo) store.undo();
    expect(store.getState().dirty).toBe(true);
  });

  it('test_projectStore_markSaved_cursor_taken_after_trimming_still_tracks_the_saved_position', () => {
    // Arrange: history already full, the cursor is read, then one more edit shifts the stack again
    const store = openStore();
    for (let i = 0; i < HISTORY_LIMIT + 3; i++) store.apply(rename(`n-${i}`));
    const cursor = store.getCursor();
    store.apply(rename('typed during the save'));
    // Act
    store.markSaved(FILE, cursor);
    // Assert
    expect(store.getState().dirty).toBe(true);
    store.undo();
    expect(store.getState().dirty).toBe(false);
  });

  it('test_projectStore_markSaved_cursor_from_a_replaced_project_is_ignored', () => {
    // Arrange: the project was replaced while the save of the old one was in flight
    const store = openStore();
    store.apply(rename('a'));
    const stale = store.getCursor();
    store.load(makeProject({ name: 'other' }), '/tmp/other.vproj.json');
    store.apply(rename('edited'));
    // Act
    store.markSaved(FILE, stale);
    // Assert: neither the path nor the dirty flag of the new project changed
    expect(store.getState()).toMatchObject({ dirty: true, path: '/tmp/other.vproj.json' });
  });

  it('test_projectStore_markSaved_cursor_from_a_closed_project_is_ignored', () => {
    const store = openStore();
    const stale = store.getCursor();
    store.close();
    store.markSaved(FILE, stale);
    expect(store.getState()).toMatchObject({ project: null, path: null });
  });

  it('test_projectStore_markSaved_without_cursor_still_marks_current_position_saved', () => {
    const store = openStore();
    store.apply(rename('a'));
    store.markSaved(FILE);
    expect(store.getState()).toMatchObject({ dirty: false, path: FILE });
  });

  it('test_projectStore_markDirty_reads_dirty_without_a_history_entry', () => {
    // Arrange
    const store = openStore();
    // Act
    store.markDirty();
    // Assert
    expect(store.getState()).toMatchObject({ dirty: true, canUndo: false, path: '/tmp/a.vproj.json' });
  });

  it('test_projectStore_markDirty_stays_dirty_through_edit_undo_redo', () => {
    // Arrange: P03 R7, a recovered project is not in its file at any history position
    const store = openStore();
    store.markDirty();
    // Act + Assert
    store.apply(rename('a'));
    store.undo();
    expect(store.getState().dirty).toBe(true);
    store.redo();
    expect(store.getState().dirty).toBe(true);
  });

  it('test_projectStore_markDirty_then_markSaved_reads_clean', () => {
    const store = openStore();
    store.markDirty();
    store.apply(rename('a'));
    store.markSaved(FILE, store.getCursor());
    expect(store.getState()).toMatchObject({ dirty: false, path: FILE });
    store.undo();
    expect(store.getState().dirty).toBe(true);
  });

  it('test_projectStore_markDirty_on_a_closed_store_changes_nothing', () => {
    const store = createProjectStore();
    store.markDirty();
    expect(store.getState()).toMatchObject({ project: null, dirty: false });
  });
});
