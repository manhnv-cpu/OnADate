import { useEffect } from 'react';
import { timelineDurationUs } from '@shared/project/timeline-index';
import { isModalOpen } from '../../lib/modal-open-guard';
import { playbackStore } from '../../state/playback-store';
import { projectStore } from '../../state/project-store';
import { isEditableTarget } from '../timeline/timeline-keymap';
import { resolveTransportKey, stepFrameUs } from './transport-model';

/** Space plays/pauses, Left/Right step one frame (and pause). Nothing happens while a modal dialog is open. Typing in a field, a focused button or a focused slider keep their own keys. */
export function useTransportKeys(): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (isModalOpen()) return;
      const project = projectStore.getState().project;
      const target = e.target instanceof HTMLElement ? e.target : null;
      const action = resolveTransportKey(e, {
        editing: isEditableTarget(target) || isEditableTarget(document.activeElement),
        onButton: target?.tagName === 'BUTTON',
        onRange: target instanceof HTMLInputElement && target.type === 'range',
      });
      if (!action || !project) return;
      e.preventDefault();
      const { isPlaying, playheadUs } = playbackStore.getState();
      if (action === 'toggle') return void (isPlaying ? playbackStore.pause() : playbackStore.play());
      playbackStore.pause();
      playbackStore.seek(stepFrameUs(playheadUs, action === 'stepForward' ? 1 : -1, project.settings.fps, timelineDurationUs(project)));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
