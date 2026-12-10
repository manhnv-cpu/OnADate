// P12a (FR-023): colour edit commands through the real project store. One command = one undo step; at most one colour effect per
// clip; the defaults leave `effects: []`; only clips on a video track can be coloured.
import { describe, expect, it } from 'vitest';
import { colorParamsOf } from '@shared/color-adjust-formula';
import { resetColorAdjustCommand, setColorAdjustCommand } from '../../../../src/renderer/features/effects/effects-commands';
import { createProjectStore } from '../../../../src/renderer/state/project-store';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../../support/project-builder';

function open() {
  const asset = makeAsset();
  const video = makeTrack('video', { order: 0 });
  const audio = makeTrack('audio', { order: 1 });
  const clip = makeClip({ trackId: video.id, assetId: asset.id });
  const audioClip = makeClip({ trackId: audio.id, assetId: asset.id });
  const store = createProjectStore();
  store.load(makeProject({ assets: [asset], tracks: [video, audio], clips: [clip, audioClip] }), null);
  const effectsOf = (id: string) => store.getState().project?.clips.find((c) => c.id === id)?.effects ?? [];
  return { store, clip, audioClip, effectsOf };
}

describe('setColorAdjustCommand', () => {
  it('test_setColorAdjust_nondefault_adds_single_effect_one_undo_step', () => {
    // Arrange
    const { store, clip, effectsOf } = open();
    // Act
    const r = store.apply(setColorAdjustCommand(clip.id, { brightness: 0.2, contrast: 1.5, saturation: 1.5 }));
    // Assert
    expect(r.ok).toBe(true);
    expect(effectsOf(clip.id)).toEqual([{ id: expect.stringMatching(/^[0-9a-f-]{36}$/), kind: 'colorAdjust', brightness: 0.2, contrast: 1.5, saturation: 1.5 }]);
    store.undo();
    expect(effectsOf(clip.id)).toEqual([]);
    expect(store.getState().canUndo).toBe(false);
  });

  it('test_setColorAdjust_twice_keeps_one_effect', () => {
    // Arrange
    const { store, clip, effectsOf } = open();
    store.apply(setColorAdjustCommand(clip.id, { brightness: 0.2, contrast: 1.5, saturation: 1.5 }));
    const firstId = effectsOf(clip.id)[0]?.id;
    // Act
    store.apply(setColorAdjustCommand(clip.id, { brightness: -0.5, contrast: 1, saturation: 2 }));
    // Assert: same effect updated in place (same id), two undo steps back to none
    expect(effectsOf(clip.id)).toEqual([{ id: firstId, kind: 'colorAdjust', brightness: -0.5, contrast: 1, saturation: 2 }]);
    store.undo();
    expect(colorParamsOf(effectsOf(clip.id))).toEqual({ brightness: 0.2, contrast: 1.5, saturation: 1.5 });
  });

  it('test_setColorAdjust_default_values_clears_effects', () => {
    // Arrange
    const { store, clip, effectsOf } = open();
    store.apply(setColorAdjustCommand(clip.id, { brightness: 0.2, contrast: 1.5, saturation: 1.5 }));
    // Act
    const r = store.apply(setColorAdjustCommand(clip.id, { brightness: 0, contrast: 1, saturation: 1 }));
    // Assert
    expect(r.ok).toBe(true);
    expect(effectsOf(clip.id)).toEqual([]);
  });

  it('test_setColorAdjust_out_of_range_throws_project_unchanged', () => {
    // Arrange
    const { store, clip, effectsOf } = open();
    const before = store.getState().project;
    // Act
    const r = store.apply(setColorAdjustCommand(clip.id, { brightness: 0, contrast: 2.5, saturation: 1 }));
    // Assert: the command threw (INTERNAL), nothing changed, no undo step
    expect(r).toMatchObject({ ok: false, error: { code: 'INTERNAL' } });
    expect(store.getState().project).toBe(before);
    expect(effectsOf(clip.id)).toEqual([]);
    expect(store.getState().canUndo).toBe(false);
  });

  it('test_setColorAdjust_clip_on_audio_track_throws', () => {
    // Arrange
    const { store, audioClip, effectsOf } = open();
    // Act
    const r = store.apply(setColorAdjustCommand(audioClip.id, { brightness: 0.2, contrast: 1, saturation: 1 }));
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'INTERNAL', details: { cause: expect.stringContaining('video track') } } });
    expect(effectsOf(audioClip.id)).toEqual([]);
  });

  it('test_setColorAdjust_missing_clip_throws', () => {
    // Arrange
    const { store } = open();
    // Act
    const r = store.apply(setColorAdjustCommand('00000000-0000-4000-8000-00000000ffff', { brightness: 0.2, contrast: 1, saturation: 1 }));
    // Assert
    expect(r.ok).toBe(false);
  });
});

describe('resetColorAdjustCommand', () => {
  it('test_resetColorAdjust_restores_0_1_1', () => {
    // Arrange
    const { store, clip, effectsOf } = open();
    store.apply(setColorAdjustCommand(clip.id, { brightness: 0.2, contrast: 1.5, saturation: 1.5 }));
    // Act
    const r = store.apply(resetColorAdjustCommand(clip.id));
    // Assert: one undo step brings the colour back
    expect(r.ok).toBe(true);
    expect(effectsOf(clip.id)).toEqual([]);
    expect(colorParamsOf(effectsOf(clip.id))).toEqual({ brightness: 0, contrast: 1, saturation: 1 });
    store.undo();
    expect(colorParamsOf(effectsOf(clip.id))).toEqual({ brightness: 0.2, contrast: 1.5, saturation: 1.5 });
  });
});
