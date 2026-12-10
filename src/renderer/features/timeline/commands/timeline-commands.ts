// Edit commands of the timeline (one EditCommand = one undo step). They only change the draft; constraint checks
// (overlap, zero length, source range, dangling references) belong to projectStore.apply, which rejects with
// VALIDATION_ERROR and leaves the project untouched. A missing target throws, which apply reports as INTERNAL.
import type { Draft } from 'immer';
import type { Clip, MediaAsset, ProjectV1, Track } from '@shared/project/project-types';
import { frameToUs } from '@shared/time';
import { DEFAULT_SUBTITLE_STYLE } from '../../../text-rasterizer/default-styles';
import type { EditCommand } from '../../../state/project-store';
import { alignUs, listItems, refKey } from './timeline-items';
import type { ItemRef } from './timeline-items';

export type { ItemRef } from './timeline-items';
export { trimItemCommand } from './trim-command';

const newId = (): string => crypto.randomUUID();
const TRACK_PREFIX: Record<Track['kind'], string> = { video: 'V', audio: 'A', text: 'T', subtitle: 'S' };

/** Whole frames of the asset: the tail partial frame is dropped so the clip's end stays on the frame grid. */
export function wholeFramesUs(durationUs: number, fps: ProjectV1['settings']['fps']): number {
  const whole = frameToUs(Math.floor((durationUs * fps) / 1_000_000), fps);
  return whole > 0 && whole <= durationUs ? whole : durationUs;
}

export function placeClipCommand(o: { assetId: string; trackId: string; startUs: number; asset: MediaAsset }): EditCommand {
  return {
    label: 'place clip',
    run(d: Draft<ProjectV1>): void {
      const lengthUs = wholeFramesUs(o.asset.probe.durationUs, d.settings.fps);
      d.clips.push({
        id: newId(),
        trackId: o.trackId,
        assetId: o.assetId,
        timelineStartUs: Math.max(0, alignUs(d, o.startUs, [], lengthUs)),
        sourceInUs: 0,
        sourceOutUs: lengthUs,
        gainDb: 0,
        audioEnabled: true,
        detachedFromClipId: null,
        fadeInUs: 0,
        fadeOutUs: 0,
        effects: [],
      });
    },
  };
}

export function moveItemCommand(ref: ItemRef, o: { trackId?: string; startUs: number }): EditCommand {
  return {
    label: `move ${ref.kind}`,
    run(d: Draft<ProjectV1>): void {
      const item = ref.kind === 'clip' ? d.clips.find((x) => x.id === ref.id) : ref.kind === 'textOverlay' ? d.textOverlays.find((x) => x.id === ref.id) : d.subtitleCues.find((x) => x.id === ref.id);
      if (!item) throw new Error('item not found');
      const lengthUs = 'startUs' in item ? item.endUs - item.startUs : 'durationUs' in item ? item.durationUs : item.sourceOutUs - item.sourceInUs;
      const startUs = Math.max(0, alignUs(d, o.startUs, [ref], lengthUs));
      if (o.trackId !== undefined) item.trackId = o.trackId;
      if ('startUs' in item) {
        item.endUs = startUs + lengthUs;
        item.startUs = startUs;
      } else {
        item.timelineStartUs = startUs;
      }
    },
  };
}

/**
 * Cuts the clip at timeline position `atUs` into two: sourceOut(first) = sourceIn(second), so no frame repeats or goes
 * missing (AC-013). The fade-out (clamped to the half's length, like the fade-in) and an outgoing transition (`fromClipId`) go with the second half. A cut at or beyond
 * an edge makes a zero-length or negative half, which the store rejects.
 */
export function splitClipCommand(clipId: string, atUs: number): EditCommand {
  return {
    label: 'split clip',
    run(d: Draft<ProjectV1>): void {
      const index = d.clips.findIndex((c) => c.id === clipId);
      const first = d.clips[index];
      if (!first) throw new Error('item not found');
      const at = alignUs(d, atUs, [{ kind: 'clip', id: clipId }]);
      const firstUs = at - first.timelineStartUs;
      const secondUs = first.sourceOutUs - first.sourceInUs - firstUs;
      const minUs = frameToUs(1, d.settings.fps);
      // A cut at or past an edge gives a zero or negative half, which the store rejects (VALIDATION_ERROR); a half that is
      // positive but shorter than one frame (an off-grid end) would pass the store, so it is refused here, like trim does.
      // 1 us of tolerance: off-grid clips give halves of minUs - 1 that still look like one frame; splitSelectedAtPlayhead uses the same bound.
      if (firstUs > 0 && secondUs > 0 && (firstUs < minUs - 1 || secondUs < minUs - 1)) throw new RangeError('split leaves a part shorter than one frame');
      const second: Clip = {
        ...first,
        id: newId(),
        timelineStartUs: at,
        sourceInUs: first.sourceInUs + firstUs,
        fadeInUs: 0,
        fadeOutUs: Math.max(0, Math.min(first.fadeOutUs, secondUs)),
        effects: first.effects.map((e) => ({ ...e, id: newId() })),
      };
      first.sourceOutUs = second.sourceInUs;
      first.fadeOutUs = 0;
      first.fadeInUs = Math.min(first.fadeInUs, Math.max(0, firstUs));
      for (const t of d.transitions) if (t.fromClipId === clipId) t.fromClipId = second.id;
      d.clips.splice(index + 1, 0, second);
    },
  };
}

/**
 * Removes items. With `ripple`, later items on the same track move left by the total length of the removed items that
 * end at or before their start (AC-014); gaps that were already there stay. Other tracks are not touched.
 */
export function deleteItemsCommand(refs: ItemRef[], ripple: boolean): EditCommand {
  return {
    label: ripple ? 'ripple delete' : 'delete',
    run(d: Draft<ProjectV1>): void {
      const gone = new Set(refs.map(refKey));
      const items = listItems(d);
      const removed = items.filter((i) => gone.has(refKey(i.ref)));
      if (removed.length !== gone.size) throw new Error('item not found');
      const shiftOf = (trackId: string, startUs: number): number =>
        ripple ? removed.reduce((sum, r) => (r.trackId === trackId && r.endUs <= startUs ? sum + (r.endUs - r.startUs) : sum), 0) : 0;
      d.clips = d.clips.filter((c) => !gone.has(refKey({ kind: 'clip', id: c.id })));
      d.transitions = d.transitions.filter((t) => ![t.fromClipId, t.toClipId].some((id) => id !== null && gone.has(refKey({ kind: 'clip', id }))));
      d.textOverlays = d.textOverlays.filter((o) => !gone.has(refKey({ kind: 'textOverlay', id: o.id })));
      d.subtitleCues = d.subtitleCues.filter((c) => !gone.has(refKey({ kind: 'subtitleCue', id: c.id })));
      if (!ripple) return;
      for (const c of d.clips) c.timelineStartUs = Math.max(0, c.timelineStartUs - shiftOf(c.trackId, c.timelineStartUs));
      for (const o of d.textOverlays) o.timelineStartUs = Math.max(0, o.timelineStartUs - shiftOf(o.trackId, o.timelineStartUs));
      for (const c of d.subtitleCues) {
        const shift = Math.min(c.startUs, shiftOf(c.trackId, c.startUs));
        c.startUs -= shift;
        c.endUs -= shift;
      }
    },
  };
}

/** New track on top of its group: `order` after the highest existing one, name "V3" / "A2" / "T1" / "S2". */
export function addTrackCommand(kind: Track['kind']): EditCommand {
  return {
    label: `add ${kind} track`,
    run(d: Draft<ProjectV1>): void {
      const sameKind = d.tracks.filter((t) => t.kind === kind).length;
      d.tracks.push({
        id: newId(),
        kind,
        order: d.tracks.reduce((max, t) => Math.max(max, t.order), -1) + 1,
        name: `${TRACK_PREFIX[kind]}${sameKind + 1}`,
        muted: false,
        locked: false,
        hidden: false,
        gainDb: 0,
        subtitleStyle: kind === 'subtitle' ? { ...DEFAULT_SUBTITLE_STYLE } : null,
      });
    },
  };
}

export function setTrackFlagsCommand(trackId: string, f: { muted?: boolean; locked?: boolean; hidden?: boolean }): EditCommand {
  return {
    label: 'track flags',
    run(d: Draft<ProjectV1>): void {
      const track = d.tracks.find((t) => t.id === trackId);
      if (!track) throw new Error('track not found');
      if (f.muted !== undefined) track.muted = f.muted;
      if (f.locked !== undefined) track.locked = f.locked;
      if (f.hidden !== undefined) track.hidden = f.hidden;
    },
  };
}
