// Pointer drag of timeline items (move, trim start, trim end). The preview is written straight to the dragged element's
// style (transform / left / width) so no React render happens while the pointer moves; ONE store command is committed on
// pointer up (undo = one step). Esc, a cancelled pointer or a refused command put the item back where it was.
// Move/up are listened for on `window`, not on the captured element: Chromium can drop pointer capture mid-drag
// (`lostpointercapture` before `pointerup`, seen in e2e), and a drag tied to the capture would then end silently.
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { TrackKind } from '@shared/project/project-types';
import { projectStore } from '../../state/project-store';
import { findItem, itemsByTrack } from './commands/timeline-items';
import type { ItemRef } from './commands/timeline-items';
import { fitsOnTrack, laneAtY, trimBoundsUs } from './drag-math';
import type { LaneBox } from './drag-math';
import { createDragSession, dragGuard, restoreItemStyle, snapshotItemStyle } from './drag-session';
import type { DragTarget } from './drag-session';
import { snapMoveStartUs, snapPositionUs } from './snap';
import { commitMove, commitTrim, snapContext } from './timeline-actions';
import { pxPerSecondToPxPerUs, pxToUs, usToPx } from './timeline-geometry';
import { timelineUi } from './timeline-ui-store';

export type DragMode = 'move' | 'trimStart' | 'trimEnd';
const DRAG_THRESHOLD_PX = 3;
const asKind = (v: string | undefined): TrackKind | null => (v === 'video' || v === 'audio' || v === 'text' || v === 'subtitle' ? v : null);

function measureLanes(): LaneBox[] {
  const lanes: LaneBox[] = [];
  for (const el of document.querySelectorAll<HTMLElement>('[data-track-id]')) {
    const kind = asKind(el.dataset.trackKind);
    const trackId = el.dataset.trackId;
    if (!kind || !trackId) continue;
    const r = el.getBoundingClientRect();
    lanes.push({ trackId, kind, top: r.top, bottom: r.bottom, locked: el.dataset.trackLocked === 'true' });
  }
  return lanes;
}

export function startItemDrag(e: ReactPointerEvent<HTMLElement>, ref: ItemRef, mode: DragMode): void {
  const handle = e.currentTarget;
  const itemEl = handle.closest<HTMLElement>('.timeline-item');
  if (e.button !== 0 || !itemEl) return;
  e.preventDefault();
  projectStore.select({ kind: ref.kind, id: ref.id });
  const project = projectStore.getState().project;
  const item = project ? findItem(project, ref) : undefined;
  const track = project?.tracks.find((t) => t.id === item?.trackId);
  if (!project || !item || !track || track.locked) return;
  const pxPerUs = pxPerSecondToPxPerUs(timelineUi.get().pxPerSecond);
  const ctx = snapContext(pxPerUs, [ref]);
  if (!ctx) return;

  const edge = mode === 'trimStart' ? 'start' : 'end';
  const bounds = mode === 'move' ? null : trimBoundsUs(project, ref, edge);
  const lanes = measureLanes();
  const originTop = lanes.find((l) => l.trackId === item.trackId)?.top ?? 0;
  const byTrack = itemsByTrack(project);
  const durationUs = item.endUs - item.startUs;
  const allowOverlap = track.kind === 'text' || track.kind === 'subtitle';
  // Before the snapshot: a stale drag on this same element is cancelled here and must restore ITS preview first.
  const release = dragGuard.tryStart(e.pointerId, () => session.finish(false));
  if (!release) return; // another pointer is dragging
  const original = snapshotItemStyle(itemEl);
  const [startX, startY] = [e.clientX, e.clientY];

  const onMove = (ev: PointerEvent): void => {
    if (ev.pointerId !== e.pointerId) return;
    if (ev.buttons === 0) return session.finish(true); // released outside the window: no pointerup reached us
    const dx = ev.clientX - startX;
    if (!session.hasTarget() && Math.hypot(dx, ev.clientY - startY) < DRAG_THRESHOLD_PX) return;
    if (!bounds) {
      const startUs = Math.max(0, snapMoveStartUs(item.startUs + pxToUs(dx, pxPerUs), durationUs, ctx));
      const trackId = laneAtY(lanes, ev.clientY, track.kind, item.trackId);
      const dy = (lanes.find((l) => l.trackId === trackId)?.top ?? originTop) - originTop;
      itemEl.style.transform = `translate(${usToPx(startUs - item.startUs, pxPerUs)}px, ${dy}px)`;
      itemEl.toggleAttribute('data-invalid', !fitsOnTrack(byTrack.get(trackId) ?? [], ref, startUs, startUs + durationUs, allowOverlap));
      session.setTarget({ type: 'move', trackId, startUs });
      return;
    }
    const raw = (edge === 'start' ? item.startUs : item.endUs) + pxToUs(dx, pxPerUs);
    const edgeUs = Math.min(bounds.maxUs, Math.max(bounds.minUs, snapPositionUs(raw, ctx)));
    const [from, to] = edge === 'start' ? [edgeUs, item.endUs] : [item.startUs, edgeUs];
    itemEl.style.left = `${usToPx(from, pxPerUs)}px`;
    itemEl.style.width = `${Math.max(2, usToPx(to - from, pxPerUs))}px`;
    session.setTarget({ type: 'trim', edge, edgeUs });
  };

  const onUp = (ev: PointerEvent): void => session.up(ev.pointerId);
  const onCancel = (ev: PointerEvent): void => session.cancel(ev.pointerId);
  const onKey = (ev: KeyboardEvent): void => {
    if (session.key(ev.key)) ev.stopPropagation();
  };
  const session = createDragSession({
    pointerId: e.pointerId,
    removeListeners() {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKey, true);
      release();
    },
    restore: () => restoreItemStyle(itemEl, original),
    releaseCapture() {
      if (handle.isConnected && handle.hasPointerCapture(e.pointerId)) handle.releasePointerCapture(e.pointerId);
    },
    commit(target: DragTarget) {
      if (target.type === 'move') commitMove(ref, target.trackId, target.startUs);
      else commitTrim(ref, target.edge, target.edgeUs);
    },
  });

  try {
    handle.setPointerCapture(e.pointerId);
  } catch {
    session.finish(false); // the pointer is already gone: do not leave the guard held
    return;
  }
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onCancel);
  window.addEventListener('keydown', onKey, true);
}
