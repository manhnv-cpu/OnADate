// After "Tách audio" the sound plays ONCE, in preview and in the export plan: the video clip is silent (audioEnabled=false) and the
// new clip on the audio track carries the sound. Both paths already follow the existing mute rules; these tests pin that down.
import { describe, expect, it } from 'vitest';
import { compileExport } from '@shared/export-compiler/compile-export';
import { buildTimelineIndex } from '@shared/project/timeline-index';
import { wantedClips } from '../../../../src/renderer/preview-engine/frame-plan';
import { detachAudioCommand } from '../../../../src/renderer/features/audio/detach-audio-command';
import { createProjectStore } from '../../../../src/renderer/state/project-store';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../../support/project-builder';

const S = 1_000_000;

function detached() {
  const asset = makeAsset();
  const v1 = makeTrack('video', { order: 0, name: 'V1' });
  const a1 = makeTrack('audio', { order: 1, name: 'A1' });
  const clip = makeClip({ trackId: v1.id, assetId: asset.id, timelineStartUs: 0, sourceInUs: 0, sourceOutUs: 4 * S });
  const store = createProjectStore();
  store.load(makeProject({ assets: [asset], tracks: [v1, a1], clips: [clip] }), null);
  const result = store.apply(detachAudioCommand(clip.id));
  const project = store.getState().project;
  if (!result.ok || !project) throw new Error('fixture: detach failed');
  const audioClip = project.clips.find((c) => c.detachedFromClipId === clip.id);
  if (!audioClip) throw new Error('fixture: no detached clip');
  return { project, asset, clip, audioClip, a1 };
}

describe('after detach: sound plays once', () => {
  it('test_wantedClips_after_detach_video_clip_silent_audio_clip_audible', () => {
    // Arrange: the proxy of the asset has a valid beto-media URL
    const { project, asset, clip, audioClip } = detached();
    const idx = buildTimelineIndex(project);
    const derived = new Map([[asset.id, { proxyUrl: `beto-media://local/proxies/${asset.id}.mp4` }]]);
    // Act
    const wanted = wantedClips(idx, derived, 1 * S);
    // Assert: the video clip is on screen but not audible; the audio clip is audible but not on screen
    expect(wanted.find((w) => w.clip.id === clip.id)).toMatchObject({ visual: true, audible: false });
    expect(wanted.find((w) => w.clip.id === audioClip.id)).toMatchObject({ visual: false, audible: true });
    expect(wanted.filter((w) => w.audible)).toHaveLength(1);
  });

  it('test_compileExport_after_detach_audio_pass_has_one_input_from_audio_track', () => {
    // Arrange
    const { project, asset } = detached();
    // Act
    const r = compileExport({ project, presetId: '1080p', quality: 1, burnSubtitles: true, rasters: [], assetPaths: { [asset.id]: '/media/a.mp4' }, outputPartPath: '/out/video.part.mp4', tmpDir: '/tmp/export-AbCdEf' });
    // Assert: one audio input, mixed alone (a second one would be the doubled sound)
    expect(r.ok).toBe(true);
    const audio = r.ok ? r.data.audio : null;
    expect(audio?.inputs).toHaveLength(1);
    expect(audio?.filterGraph).toContain('amix=inputs=1:');
  });

  it('test_compileExport_before_detach_audio_pass_has_one_input_from_the_video_clip', () => {
    // Arrange: control, so the test above is not true by accident (the same project without the detach)
    const asset = makeAsset();
    const v1 = makeTrack('video', { order: 0 });
    const project = makeProject({ assets: [asset], tracks: [v1], clips: [makeClip({ trackId: v1.id, assetId: asset.id })] });
    // Act
    const r = compileExport({ project, presetId: '1080p', quality: 1, burnSubtitles: true, rasters: [], assetPaths: { [asset.id]: '/media/a.mp4' }, outputPartPath: '/out/video.part.mp4', tmpDir: '/tmp/export-AbCdEf' });
    // Assert
    expect(r.ok ? r.data.audio?.inputs : null).toHaveLength(1);
  });
});
