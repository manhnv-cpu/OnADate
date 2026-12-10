import { useId } from 'react';
import { GAIN_DB_MAX, GAIN_DB_MIN } from '@shared/audio-gain';
import { clipDurationUs } from '@shared/project/timeline-index';
import { useT } from '../../i18n/i18n';
import { useProjectStore } from '../../state/project-store';
import type { Selection } from '../../state/project-store';
import { NumberField } from '../text/fields';
import '../text/text.css';
import { applyAudioEdit } from './audio-actions';
import { setClipFadesCommand, setClipGainCommand, setTrackGainCommand } from './audio-commands';
import { canDetachAudio } from './detach-audio-command';
import { detachSelectedClipAudio } from './detach-audio-actions';

const US_PER_S = 1_000_000;
const toSeconds = (us: number): number => us / US_PER_S;
const toUs = (seconds: number): number => Math.round(seconds * US_PER_S); // a whole number of microseconds, as the project file requires

/** The selected clip's sound: its gain, the gain of its track (D5: no track picker exists yet) and fade in/out in seconds. */
export function AudioInspector({ selection }: { selection: Selection }) {
  const t = useT();
  const headingId = useId();
  const clip = useProjectStore((s) => s.project?.clips.find((c) => c.id === selection.id));
  const track = useProjectStore((s) => s.project?.tracks.find((x) => x.id === clip?.trackId));
  const detachable = useProjectStore((s) => (s.project ? canDetachAudio(s.project, selection.id) : false));
  if (!clip || !track) return null;
  const durationS = toSeconds(clipDurationUs(clip));
  const fadeInS = toSeconds(clip.fadeInUs);
  const fadeOutS = toSeconds(clip.fadeOutUs);
  return (
    <section className="tx-section" aria-labelledby={headingId} data-testid="audio-inspector">
      <h3 id={headingId}>{t('audio.inspector.title')}</h3>
      <NumberField label={t('audio.clipGain')} testId="audio-clip-gain" value={clip.gainDb} min={GAIN_DB_MIN} max={GAIN_DB_MAX} step={0.5} onCommit={(db) => applyAudioEdit(setClipGainCommand(clip.id, db))} />
      <NumberField label={t('audio.trackGain', { track: track.name })} testId="audio-track-gain" value={track.gainDb} min={GAIN_DB_MIN} max={GAIN_DB_MAX} step={0.5} onCommit={(db) => applyAudioEdit(setTrackGainCommand(track.id, db))} />
      <div className="tx-row">
        <NumberField label={t('audio.fadeIn')} testId="audio-fade-in" value={fadeInS} min={0} max={Math.max(0, durationS - fadeOutS)} step={0.1} onCommit={(s) => applyAudioEdit(setClipFadesCommand(clip.id, { fadeInUs: toUs(s) }))} />
        <NumberField label={t('audio.fadeOut')} testId="audio-fade-out" value={fadeOutS} min={0} max={Math.max(0, durationS - fadeInS)} step={0.1} onCommit={(s) => applyAudioEdit(setClipFadesCommand(clip.id, { fadeOutUs: toUs(s) }))} />
      </div>
      {detachable ? (
        <button type="button" data-testid="audio-detach" onClick={() => void detachSelectedClipAudio()}>
          {t('audio.detach')}
        </button>
      ) : null}
    </section>
  );
}
