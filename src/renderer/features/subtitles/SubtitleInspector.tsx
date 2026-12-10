import { useId } from 'react';
import { useT } from '../../i18n/i18n';
import { useProjectStore } from '../../state/project-store';
import type { Selection } from '../../state/project-store';
import { DEFAULT_SUBTITLE_STYLE } from '../../text-rasterizer/default-styles';
import { TextStyleFields } from '../text/TextStyleFields';
import '../text/text.css';
import { CueListEditor } from './CueListEditor';
import { editSubtitles } from './subtitle-actions';
import { setSubtitleStyleCommand } from './subtitle-commands';
import { useSubtitleUi } from './subtitle-ui-store';
import { SubtitleNoticeView } from './SubtitleNoticeView';

/** A subtitle track (selected itself, or through one of its cues): import/export progress and result, the text style of the whole track, and its cues. */
export function SubtitleInspector({ selection }: { selection: Selection }) {
  const t = useT();
  const headingId = useId();
  const trackId = useProjectStore((s) => (selection.kind === 'track' ? selection.id : s.project?.subtitleCues.find((c) => c.id === selection.id)?.trackId));
  const track = useProjectStore((s) => s.project?.tracks.find((x) => x.id === trackId));
  const projectId = useProjectStore((s) => s.project?.id);
  const busy = useSubtitleUi((s) => s.busy);
  if (!track || projectId === undefined) return null;
  const style = track.subtitleStyle ?? DEFAULT_SUBTITLE_STYLE;
  return (
    <section className="tx-section" aria-labelledby={headingId} data-testid="subtitle-inspector">
      <h3 id={headingId}>
        {t('subtitles.inspector.title')} · {track.name}
      </h3>
      {/* always mounted, so a screen reader announces "Đang nhập…" when it appears (UI review M6, L2) */}
      <div className="tx-busy" role="status" aria-live="polite" data-testid="subtitle-busy">
        {busy === null ? '' : t(`subtitles.busy.${busy}`)}
      </div>
      <SubtitleNoticeView projectId={projectId} trackId={track.id} />
      <h4>{t('subtitles.style.title')}</h4>
      <TextStyleFields style={style} onChange={(patch) => void editSubtitles(setSubtitleStyleCommand(track.id, { ...style, ...patch }), track.id)} />
      <CueListEditor trackId={track.id} selectedCueId={selection.kind === 'subtitleCue' ? selection.id : null} />
    </section>
  );
}
