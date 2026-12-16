import { describe, expect, it } from 'vitest';
import { createNewProject } from '../../../../src/renderer/features/project/create-new-project';
import { checkProjectConstraints } from '../../../../src/shared/project/project-constraints';
import { validateProjectV1 } from '../../../../src/shared/project/project-schema';
import { CURRENT_SCHEMA_VERSION } from '@shared/project/project-types';

describe('createNewProject', () => {
  it('test_createNewProject_9x16_30fps_has_1080x1920_and_current_schemaVersion', () => {
    // Act
    const p = createNewProject({ name: 'Vlog', aspect: '9:16', fps: 30 });
    // Assert (AC-001)
    expect(p.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(p.settings).toEqual({ aspect: '9:16', width: 1080, height: 1920, fps: 30, sampleRate: 48000 });
    expect(p.name).toBe('Vlog');
  });

  it('test_createNewProject_16x9_60fps_has_1920x1080', () => {
    const p = createNewProject({ name: 'Wide', aspect: '16:9', fps: 60 });
    expect(p.settings).toEqual({ aspect: '16:9', width: 1920, height: 1080, fps: 60, sampleRate: 48000 });
  });

  it('test_createNewProject_result_passes_schema_and_constraints', () => {
    for (const aspect of ['16:9', '9:16'] as const) {
      for (const fps of [30, 60] as const) {
        const p = createNewProject({ name: 'X', aspect, fps });
        expect(validateProjectV1(p).ok).toBe(true);
        expect(checkProjectConstraints(p)).toEqual([]);
      }
    }
  });

  it('test_createNewProject_has_2_video_2_audio_1_text_1_subtitle_tracks_in_order', () => {
    const p = createNewProject({ name: 'X', aspect: '16:9', fps: 30 });
    expect(p.tracks.map((t) => t.kind)).toEqual(['video', 'video', 'audio', 'audio', 'text', 'subtitle']);
    expect(p.tracks.map((t) => t.order)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(p.tracks.filter((t) => t.subtitleStyle !== null).map((t) => t.kind)).toEqual(['subtitle']);
    expect(p.tracks.every((t) => t.name.length > 0 && !t.muted && !t.locked && !t.hidden && t.gainDb === 0)).toBe(true);
  });

  it('test_createNewProject_is_empty_and_ids_are_unique_per_call', () => {
    const a = createNewProject({ name: 'X', aspect: '16:9', fps: 30 });
    const b = createNewProject({ name: 'X', aspect: '16:9', fps: 30 });
    expect([a.assets, a.clips, a.textOverlays, a.subtitleCues, a.transitions]).toEqual([[], [], [], [], []]);
    expect(a.lastExport).toBeNull();
    expect(a.id).not.toBe(b.id);
    expect(new Set([...a.tracks.map((t) => t.id), a.id]).size).toBe(7);
  });

  it('test_createNewProject_timestamps_are_equal_iso_dates', () => {
    const p = createNewProject({ name: 'X', aspect: '16:9', fps: 30 });
    expect(p.createdAt).toBe(p.updatedAt);
    expect(new Date(p.createdAt).toISOString()).toBe(p.createdAt);
  });

  it.each([['  Chuyến đi  ', 'Chuyến đi'], ['', 'Untitled'], ['   ', 'Untitled']])('test_createNewProject_name_%j_becomes_%j', (input, expected) => {
    expect(createNewProject({ name: input, aspect: '16:9', fps: 30 }).name).toBe(expected);
  });
});
