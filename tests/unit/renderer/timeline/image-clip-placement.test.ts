// T-111 phase 05 s1: an image asset (probe.durationUs = 60 min) is placed 3 s long on a video track, refused on an audio track,
// and then trims, extends and moves like a video clip.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { commitMove, commitTrim, dropAsset } from '../../../../src/renderer/features/timeline/timeline-actions';
import { placeClipCommand } from '../../../../src/renderer/features/timeline/commands/timeline-commands';
import { timelineUi } from '../../../../src/renderer/features/timeline/timeline-ui-store';
import { projectStore } from '../../../../src/renderer/state/project-store';
import type { MediaAsset } from '../../../../src/shared/project/project-types';
import { makeImageAsset } from '../../../support/image-asset';
import { makeFixture } from './timeline-fixtures';

const MIN_60_US = 3_600_000_000;
const PX_PER_US = 50 / 1_000_000;
let fx: ReturnType<typeof makeFixture>;
let image: MediaAsset;
const project = () => projectStore.getState().project!;
const clipsOn = (trackId: string) => project().clips.filter((c) => c.trackId === trackId).sort((a, b) => a.timelineStartUs - b.timelineStartUs);
const lengthOf = (c: { sourceInUs: number; sourceOutUs: number }) => c.sourceOutUs - c.sourceInUs;

beforeEach(() => {
  fx = makeFixture();
  image = makeImageAsset({ id: '00000000-0000-4000-8000-00000000a0f1' });
  projectStore.load({ ...fx.project, assets: [...fx.project.assets, image] }, null);
  timelineUi.set({ pxPerSecond: 50, snapEnabled: true, rippleEnabled: false, notice: null });
});
afterEach(() => projectStore.close());

describe('image clip placement', () => {
  it('test_placeClip_image_on_video_track_is_3s_on_frame_grid', () => {
    // Arrange: V2 is empty, 30 fps
    // Act: through the drop action and through the command itself
    const dropped = dropAsset(image.id, fx.v2.id, 0, PX_PER_US);
    // Assert
    expect(dropped).toBe(true);
    const [clip] = clipsOn(fx.v2.id);
    expect(lengthOf(clip!)).toBe(3_000_000);
    expect(clip?.sourceInUs).toBe(0);
    expect(Math.round((lengthOf(clip!) * 30) / 1_000_000)).toBe(90); // whole frames
    const viaCommand = projectStore.apply(placeClipCommand({ assetId: image.id, trackId: fx.v1.id, startUs: 20_000_000, asset: image }));
    expect(viaCommand.ok).toBe(true);
    expect(lengthOf(clipsOn(fx.v1.id).at(-1)!)).toBe(3_000_000);
  });

  it('test_placeClip_image_on_audio_track_is_refused_wrongTrack', () => {
    // Arrange: A1 is an audio track
    // Act
    const dropped = dropAsset(image.id, fx.a1.id, 0, PX_PER_US);
    // Assert
    expect(dropped).toBe(false);
    expect(clipsOn(fx.a1.id)).toHaveLength(0);
    expect(timelineUi.get().notice?.key).toBe('timeline.notice.wrongTrack');
  });

  it('test_trim_image_clip_extends_past_3s_up_to_60min', () => {
    // Arrange
    dropAsset(image.id, fx.v2.id, 0, PX_PER_US);
    const ref = { kind: 'clip', id: clipsOn(fx.v2.id)[0]!.id } as const;
    // Act: extend the end to 10 s, then trim it back to 1 s, then ask for more than 60 min
    expect(commitTrim(ref, 'end', 10_000_000)).toBe(true);
    const extended = lengthOf(clipsOn(fx.v2.id)[0]!);
    expect(commitTrim(ref, 'end', 1_000_000)).toBe(true);
    const trimmed = lengthOf(clipsOn(fx.v2.id)[0]!);
    commitTrim(ref, 'end', MIN_60_US + 5_000_000);
    const capped = lengthOf(clipsOn(fx.v2.id)[0]!);
    // Assert
    expect(extended).toBe(10_000_000);
    expect(trimmed).toBe(1_000_000);
    expect(capped).toBe(MIN_60_US);
  });

  it('test_moveClip_image_like_video', () => {
    // Arrange
    dropAsset(image.id, fx.v2.id, 0, PX_PER_US);
    const ref = { kind: 'clip', id: clipsOn(fx.v2.id)[0]!.id } as const;
    // Act: move along V2, then onto V1 behind the video clips (they end at 12 s)
    const along = commitMove(ref, fx.v2.id, 5_000_000);
    const across = commitMove(ref, fx.v1.id, 13_000_000);
    // Assert
    expect(along).toBe(true);
    expect(across).toBe(true);
    const moved = clipsOn(fx.v1.id).at(-1)!;
    expect(moved.assetId).toBe(image.id);
    expect(moved.timelineStartUs).toBe(13_000_000);
    expect(lengthOf(moved)).toBe(3_000_000);
    expect(clipsOn(fx.v2.id)).toHaveLength(0);
  });
});
