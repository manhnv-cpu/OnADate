// Edits the timeline UI triggers (keys, toolbar, drop, drag end). Each one is a single store command; a refused command
// leaves the project untouched and sets a localised notice. Logic only: no React, no DOM.
import { isVisualAsset, placedLengthUs } from '@shared/project/asset-kinds';
import type { Track } from '@shared/project/project-types';
import { frameToUs, snapToFrameUs } from '@shared/time';
import { catalog } from '../../i18n/i18n';
import { playbackStore } from '../../state/playback-store';
import { projectStore } from '../../state/project-store';
import type { EditCommand } from '../../state/project-store';
import { addTrackCommand, deleteItemsCommand, moveItemCommand, placeClipCommand, setTrackFlagsCommand, splitClipCommand, trimItemCommand } from './commands/timeline-commands';
import type { ItemRef } from './commands/timeline-commands';
import { collectEdgesUs, findItem } from './commands/timeline-items';
import { snapMoveStartUs } from './snap';
import type { SnapContext } from './snap';
import { timelineUi } from './timeline-ui-store';

const notify = (key: string): void => timelineUi.set({ notice: { key } });
const refuse = (key: string): false => {
  notify(key);
  return false;
};

/** First violation code of a VALIDATION_ERROR (details.violations[0].code), if the shape is as the store builds it. */
function violationCode(details: Record<string, unknown> | undefined): string | undefined {
  const list = details?.violations;
  const first: unknown = Array.isArray(list) ? list[0] : undefined;
  const code = typeof first === 'object' && first !== null ? (first as { code?: unknown }).code : undefined;
  return typeof code === 'string' ? code : undefined;
}

/** Notice key for a refused edit: the message of its first violation code, or the generic one when there is none or it is unknown. */
export function rejectNoticeKey(details: Record<string, unknown> | undefined): string {
  const code = violationCode(details);
  const key = code ? `timeline.notice.rejected.${code}` : undefined;
  return key !== undefined && key in catalog.vi && key in catalog.en ? key : 'timeline.notice.rejected';
}

function run(cmd: EditCommand): boolean {
  const result = projectStore.apply(cmd);
  if (result.ok) {
    if (timelineUi.get().notice) timelineUi.set({ notice: null });
    return true;
  }
  notify(result.error.code === 'VALIDATION_ERROR' ? rejectNoticeKey(result.error.details) : 'timeline.notice.rejected');
  return false;
}

const isLocked = (trackId: string): boolean => projectStore.getState().project?.tracks.find((t) => t.id === trackId)?.locked === true;

export function snapContext(pxPerUs: number, exclude: ItemRef[] = []): SnapContext | null {
  const project = projectStore.getState().project;
  if (!project) return null;
  return { fps: project.settings.fps, edgesUs: collectEdgesUs(project, exclude), playheadUs: playbackStore.getState().playheadUs, pxPerUs, thresholdPx: 8, enabled: timelineUi.get().snapEnabled };
}

export function splitSelectedAtPlayhead(): boolean {
  const { project, selection } = projectStore.getState();
  if (!project || selection?.kind !== 'clip') return refuse('timeline.notice.nothingSelected');
  const item = findItem(project, { kind: 'clip', id: selection.id });
  if (!item) return false;
  if (isLocked(item.trackId)) return refuse('timeline.notice.locked');
  const atUs = snapToFrameUs(playbackStore.getState().playheadUs, project.settings.fps);
  const minUs = frameToUs(1, project.settings.fps) - 1; // 1 us tolerance: a visually one-frame half of an off-grid clip is fine
  if (atUs - item.startUs < minUs || item.endUs - atUs < minUs) return refuse('timeline.notice.splitOutside');
  return run(splitClipCommand(selection.id, atUs));
}

export function deleteSelected(): boolean {
  const { project, selection } = projectStore.getState();
  if (!project || !selection || (selection.kind !== 'clip' && selection.kind !== 'textOverlay' && selection.kind !== 'subtitleCue')) {
    return refuse('timeline.notice.nothingSelected');
  }
  const ref: ItemRef = { kind: selection.kind, id: selection.id };
  const item = findItem(project, ref);
  if (!item) return false;
  if (isLocked(item.trackId)) return refuse('timeline.notice.locked');
  return run(deleteItemsCommand([ref], timelineUi.get().rippleEnabled));
}

/** Track the item is on now, or undefined when it is not in the open project. */
function trackOf(ref: ItemRef): string | undefined {
  const project = projectStore.getState().project;
  return project ? findItem(project, ref)?.trackId : undefined;
}

/** A locked track neither gives up nor receives an item. */
export function commitMove(ref: ItemRef, trackId: string, startUs: number): boolean {
  const source = trackOf(ref);
  if (isLocked(trackId) || (source !== undefined && isLocked(source))) return refuse('timeline.notice.locked');
  return run(moveItemCommand(ref, { trackId, startUs }));
}

export function commitTrim(ref: ItemRef, edge: 'start' | 'end', edgeUs: number): boolean {
  const source = trackOf(ref);
  if (source !== undefined && isLocked(source)) return refuse('timeline.notice.locked');
  return run(trimItemCommand(ref, edge, edgeUs));
}

/** A bin asset dropped on a track at `rawStartUs`: video and images on video tracks, audio on audio tracks, start snapped. */
export function dropAsset(assetId: string, trackId: string, rawStartUs: number, pxPerUs: number): boolean {
  const project = projectStore.getState().project;
  const asset = project?.assets.find((a) => a.id === assetId);
  const track = project?.tracks.find((t) => t.id === trackId);
  if (!project || !asset || !track) return false;
  if (track.locked) return refuse('timeline.notice.locked');
  const fits = track.kind === 'audio' ? asset.kind === 'audio' : track.kind === 'video' && isVisualAsset(asset); // images go on video tracks
  if (!fits) return refuse('timeline.notice.wrongTrack');
  const ctx = snapContext(pxPerUs);
  const durationUs = placedLengthUs(asset, project.settings.fps); // the length that is placed, not the raw duration
  const startUs = ctx ? snapMoveStartUs(Math.max(0, rawStartUs), durationUs, ctx) : rawStartUs;
  return run(placeClipCommand({ assetId, trackId, startUs, asset }));
}

export const addTrack = (kind: Track['kind']): boolean => run(addTrackCommand(kind));
export const setTrackFlag = (trackId: string, f: { muted?: boolean; locked?: boolean; hidden?: boolean }): boolean => run(setTrackFlagsCommand(trackId, f));
