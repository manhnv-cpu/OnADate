// P12a: what the effects inspector does with a colour command: apply it on the app's project store, show a notice when refused.
import { beforeEach, describe, expect, it } from 'vitest';
import { applyEffectEdit } from '../../../../src/renderer/features/effects/effects-actions';
import { setColorAdjustCommand } from '../../../../src/renderer/features/effects/effects-commands';
import { timelineUi } from '../../../../src/renderer/features/timeline/timeline-ui-store';
import { projectStore } from '../../../../src/renderer/state/project-store';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../../support/project-builder';

function load() {
  const asset = makeAsset();
  const video = makeTrack('video', { order: 0 });
  const clip = makeClip({ trackId: video.id, assetId: asset.id });
  projectStore.load(makeProject({ assets: [asset], tracks: [video], clips: [clip] }), null);
  return { clip };
}

beforeEach(() => {
  timelineUi.set({ notice: null });
});

describe('applyEffectEdit', () => {
  it('test_applyEffectEdit_rejected_sets_notice_effects_notice_rejected', () => {
    // Arrange
    const { clip } = load();
    // Act
    const applied = applyEffectEdit(setColorAdjustCommand(clip.id, { brightness: 3, contrast: 1, saturation: 1 }));
    // Assert
    expect(applied).toBe(false);
    expect(timelineUi.get().notice).toEqual({ key: 'effects.notice.rejected' });
    expect(projectStore.getState().project?.clips[0]?.effects).toEqual([]);
  });

  it('test_applyEffectEdit_ok_clears_notice', () => {
    // Arrange
    const { clip } = load();
    timelineUi.set({ notice: { key: 'effects.notice.rejected' } });
    // Act
    const applied = applyEffectEdit(setColorAdjustCommand(clip.id, { brightness: 0.2, contrast: 1, saturation: 1 }));
    // Assert
    expect(applied).toBe(true);
    expect(timelineUi.get().notice).toBeNull();
    expect(projectStore.getState().project?.clips[0]?.effects).toHaveLength(1);
  });
});
