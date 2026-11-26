import { describe, expect, it, vi } from 'vitest';
import { HISTORY_LIMIT, createProjectStore } from '../../../../src/renderer/state/project-store';
import { createPlaybackStore } from '../../../../src/renderer/state/playback-store';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../../support/project-builder';

const rename = (name: string) => ({ label: `rename ${name}`, run: (d: { name: string }) => void (d.name = name) });

function loadedStore() {
  const asset = makeAsset();
  const track = makeTrack('video');
  const clip = makeClip({ trackId: track.id, assetId: asset.id });
  const project = makeProject({ name: 'base', assets: [asset], tracks: [track], clips: [clip] });
  const store = createProjectStore();
  store.load(project, '/tmp/a.vproj.json');
  return { store, project, asset, track, clip };
}

describe('projectStore', () => {
  it('test_projectStore_apply_violation_returns_VALIDATION_ERROR_state_unchanged', () => {
    // Arrange: a command that adds a clip pointing at a missing asset
    const { store, track } = loadedStore();
    const before = store.getState();
    const bad = { label: 'bad clip', run: (d: { clips: unknown[] }) => void d.clips.push(makeClip({ trackId: track.id, assetId: '00000000-0000-4000-8000-0000000fffff', timelineStartUs: 9_000_000 })) };
    // Act
    const result = store.apply(bad);
    // Assert
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('VALIDATION_ERROR');
    expect(store.getState()).toBe(before);
    expect(store.getState().canUndo).toBe(false);
  });

  it('test_projectStore_apply_valid_command_marks_dirty_and_enables_undo', () => {
    const { store } = loadedStore();
    expect(store.getState()).toMatchObject({ dirty: false, canUndo: false, canRedo: false, path: '/tmp/a.vproj.json' });
    const result = store.apply(rename('after'));
    expect(result.ok).toBe(true);
    expect(store.getState()).toMatchObject({ dirty: true, canUndo: true, canRedo: false });
    expect(store.getState().project?.name).toBe('after');
  });

  it('test_projectStore_apply_throwing_command_returns_INTERNAL_state_unchanged', () => {
    const { store } = loadedStore();
    const before = store.getState();
    const result = store.apply({ label: 'boom', run: () => { throw new Error('boom'); } });
    expect(result.ok === false && result.error.code).toBe('INTERNAL');
    expect(store.getState()).toBe(before);
  });

  it('test_projectStore_apply_without_project_returns_VALIDATION_ERROR', () => {
    const result = createProjectStore().apply(rename('x'));
    expect(result.ok === false && result.error.code).toBe('VALIDATION_ERROR');
  });

  it('test_projectStore_undo_redo_150_steps_restores_states', () => {
    // Arrange
    const { store } = loadedStore();
    const names = ['base'];
    for (let i = 1; i <= 150; i++) {
      store.apply(rename(`step-${i}`));
      names.push(`step-${i}`);
    }
    // Act + Assert: walk back to the start, then forward to the end
    for (let i = 149; i >= 0; i--) {
      store.undo();
      expect(store.getState().project?.name).toBe(names[i]);
    }
    expect(store.getState().canUndo).toBe(false);
    for (let i = 1; i <= 150; i++) {
      store.redo();
      expect(store.getState().project?.name).toBe(names[i]);
    }
    expect(store.getState().canRedo).toBe(false);
  });

  it('test_projectStore_history_capped_at_200', () => {
    // Arrange
    const { store } = loadedStore();
    for (let i = 1; i <= 250; i++) store.apply(rename(`step-${i}`));
    // Act
    let undone = 0;
    while (store.getState().canUndo) {
      store.undo();
      undone += 1;
    }
    // Assert: only the last 200 commands can be undone; state stops at step 50
    expect(HISTORY_LIMIT).toBe(200);
    expect(undone).toBe(200);
    expect(store.getState().project?.name).toBe('step-50');
  });

  it('test_projectStore_new_command_after_undo_clears_redo', () => {
    const { store } = loadedStore();
    store.apply(rename('a'));
    store.undo();
    expect(store.getState().canRedo).toBe(true);
    store.apply(rename('b'));
    expect(store.getState().canRedo).toBe(false);
  });

  it('test_projectStore_dirty_follows_saved_position_through_undo_redo', () => {
    const { store } = loadedStore();
    store.apply(rename('a'));
    store.markSaved('/tmp/saved.vproj.json');
    expect(store.getState()).toMatchObject({ dirty: false, path: '/tmp/saved.vproj.json' });
    store.undo();
    expect(store.getState().dirty).toBe(true);
    store.redo();
    expect(store.getState().dirty).toBe(false);
  });

  it('test_projectStore_subscribe_notifies_on_change_until_unsubscribed', () => {
    const { store } = loadedStore();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    store.apply(rename('a'));
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    store.apply(rename('b'));
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('test_projectStore_selection_dropped_when_entity_removed_by_undo', () => {
    const { store, track, asset } = loadedStore();
    const added = makeClip({ trackId: track.id, assetId: asset.id, timelineStartUs: 5_000_000 });
    store.apply({ label: 'add', run: (d) => void d.clips.push(added) });
    store.select({ kind: 'clip', id: added.id });
    expect(store.getState().selection).toEqual({ kind: 'clip', id: added.id });
    store.undo();
    expect(store.getState().selection).toBeNull();
  });

  it('test_projectStore_load_resets_history_and_close_clears_project', () => {
    const { store, project } = loadedStore();
    store.apply(rename('a'));
    store.load(project, null);
    expect(store.getState()).toMatchObject({ canUndo: false, dirty: false, path: null });
    store.close();
    expect(store.getState()).toMatchObject({ project: null, path: null, selection: null });
  });
});

describe('playbackStore', () => {
  it('test_playbackStore_seek_rounds_and_clamps_to_non_negative_integer_us', () => {
    const store = createPlaybackStore();
    store.seek(1_500_000.6);
    expect(store.getState().playheadUs).toBe(1_500_001);
    store.seek(-5);
    expect(store.getState().playheadUs).toBe(0);
  });

  it('test_playbackStore_play_pause_toggle_and_notify', () => {
    const store = createPlaybackStore();
    const listener = vi.fn();
    store.subscribe(listener);
    store.play();
    expect(store.getState().isPlaying).toBe(true);
    store.pause();
    expect(store.getState().isPlaying).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
