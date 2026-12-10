import { useMemo } from 'react';
import type { ProjectV1 } from '@shared/project/project-types';
import { timelineDurationUs } from '@shared/project/timeline-index';
import { snapToFrameUs } from '@shared/time';
import { Icon } from '../../app/icons';
import { useT } from '../../i18n/i18n';
import { playbackStore, usePlayback } from '../../state/playback-store';
import { formatTimecode, stepFrameUs } from './transport-model';
import { useTransportKeys } from './use-transport-keys';

export function Transport({ project }: { project: ProjectV1 }) {
  const t = useT();
  useTransportKeys();
  const playing = usePlayback((s) => s.isPlaying);
  const playheadUs = usePlayback((s) => s.playheadUs);
  const durationUs = useMemo(() => timelineDurationUs(project), [project]);
  const fps = project.settings.fps;
  const empty = durationUs <= 0;
  const step = (dir: 1 | -1): void => {
    playbackStore.pause();
    playbackStore.seek(stepFrameUs(playheadUs, dir, fps, durationUs));
  };
  return (
    <div className="preview-transport" role="group" aria-label={t('preview.transport')}>
      <button type="button" className="btn-ico" data-testid="preview-step-back" disabled={empty} aria-label={t('preview.stepBack')} title={t('preview.stepBackTitle')} onClick={() => step(-1)}>
        <Icon name="back" />
      </button>
      <button type="button" className="btn-ico" data-testid="preview-play" disabled={empty} aria-label={t(playing ? 'preview.pause' : 'preview.play')} title={t(playing ? 'preview.pauseTitle' : 'preview.playTitle')} aria-pressed={playing} onClick={() => (playing ? playbackStore.pause() : playbackStore.play())}>
        <Icon name={playing ? 'pause' : 'play'} />
      </button>
      <button type="button" className="btn-ico" data-testid="preview-step-forward" disabled={empty} aria-label={t('preview.stepForward')} title={t('preview.stepForwardTitle')} onClick={() => step(1)}>
        <Icon name="fwd" />
      </button>
      <input
        type="range"
        className="preview-seek"
        data-testid="preview-seek"
        aria-label={t('preview.seek')}
        min={0}
        max={Math.max(durationUs, 1)}
        step={1}
        disabled={empty}
        value={Math.min(playheadUs, Math.max(durationUs, 1))}
        onChange={(e) => playbackStore.seek(snapToFrameUs(Number(e.target.value), fps))}
      />
      <span className="preview-timecode" data-testid="preview-timecode">
        {formatTimecode(playheadUs, fps)} / {formatTimecode(durationUs, fps)}
      </span>
    </div>
  );
}
