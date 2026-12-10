import { memo } from 'react';
import type { Track } from '@shared/project/project-types';
import { Icon } from '../../app/icons';
import type { IconName } from '../../app/icons';
import { useT } from '../../i18n/i18n';
import { setTrackFlag } from './timeline-actions';

type Flag = 'muted' | 'locked' | 'hidden';
const FLAGS: { flag: Flag; on: string; off: string; iconOn: IconName; iconOff: IconName; kinds: Track['kind'][] }[] = [
  { flag: 'muted', on: 'timeline.track.unmute', off: 'timeline.track.mute', iconOn: 'spk-off', iconOff: 'spk', kinds: ['video', 'audio'] },
  { flag: 'locked', on: 'timeline.track.unlock', off: 'timeline.track.lock', iconOn: 'lock', iconOff: 'unlock', kinds: ['video', 'audio', 'text', 'subtitle'] },
  { flag: 'hidden', on: 'timeline.track.show', off: 'timeline.track.hide', iconOn: 'eye-off', iconOff: 'eye', kinds: ['video', 'text', 'subtitle'] },
];

export const TrackHeader = memo(function TrackHeader({ track }: { track: Track }) {
  const t = useT();
  return (
    <div className="timeline-header" data-testid="track-header" data-track-id={track.id}>
      <span className="timeline-header-name" title={track.name}>
        {track.name}
      </span>
      {FLAGS.filter((f) => f.kinds.includes(track.kind)).map((f) => {
        const active = track[f.flag];
        return (
          <button
            key={f.flag}
            type="button"
            className="timeline-flag btn-ico"
            data-testid={`track-${f.flag}`}
            aria-pressed={active}
            aria-label={t(active ? f.on : f.off, { name: track.name })}
            title={t(active ? f.on : f.off, { name: track.name })}
            onClick={() => void setTrackFlag(track.id, { [f.flag]: !active })}
          >
            <Icon name={active ? f.iconOn : f.iconOff} />
          </button>
        );
      })}
    </div>
  );
});
