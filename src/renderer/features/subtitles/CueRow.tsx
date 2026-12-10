import { memo, useId, useState } from 'react';
import type { SubtitleCue } from '@shared/project/project-types';
import { useT } from '../../i18n/i18n';
import { LineField, TextAreaField } from '../text/fields';
import '../text/text.css';
import { editSubtitles } from './subtitle-actions';
import { updateCueCommand } from './subtitle-commands';
import { rejectedNotice } from './subtitle-messages';
import { formatTimecode, parseTimecode } from './timecode';

const MAX_CUE_CHARS = 1000;
const EXCERPT_CHARS = 40;
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** The start of a cue's text for its accessible name: the first line, at most 40 characters. */
function excerpt(text: string): string {
  const first = text.split(/\r\n|\r|\n/)[0]?.trim() ?? '';
  const chars = [...graphemes.segment(first)].map((s) => s.segment);
  return chars.length > EXCERPT_CHARS ? `${chars.slice(0, EXCERPT_CHARS).join('')}…` : first;
}

interface CueRowProps {
  cue: SubtitleCue;
  /** 0-based place in the list; the user reads "Câu {index + 1}". */
  index: number;
  selected: boolean;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
}

/**
 * One cue of the list: start, end (hh:mm:ss,mmm), text, delete. Focusing any part selects the cue, so the timeline and the preview follow.
 * The row is named after its cue and marked when selected (UI review H2); a refused time is explained next to its field (H3).
 */
export const CueRow = memo(function CueRow({ cue, index, selected, onSelect, onDelete }: CueRowProps) {
  const t = useT();
  const nameId = useId();
  const [refused, setRefused] = useState<{ field: 'startUs' | 'endUs'; key: string } | null>(null);
  const start = formatTimecode(cue.startUs);
  /** A field commits only when its text differs from what the cue shows now, so a cue's stored microseconds are never rounded by looking at it. */
  const setTime = (field: 'startUs' | 'endUs') => (text: string): void => {
    const us = parseTimecode(text);
    if (us === null || text === formatTimecode(cue[field])) return;
    const result = editSubtitles(updateCueCommand(cue.id, field === 'startUs' ? { startUs: us } : { endUs: us }), cue.trackId, 'row');
    setRefused(result.ok ? null : { field, key: rejectedNotice(result.error).key });
  };
  const validTime = (text: string): boolean => parseTimecode(text) !== null;
  const timeField = (field: 'startUs' | 'endUs') => ({
    placeholder: t('subtitles.cue.timePlaceholder'),
    invalidText: t('subtitles.cue.timeInvalid'),
    error: refused?.field === field ? t(refused.key) : null,
    isValid: validTime,
    onCommit: setTime(field),
  });
  return (
    <li
      className={`tx-cue${selected ? ' tx-cue-selected' : ''}`}
      data-testid="cue-row"
      data-cue-id={cue.id}
      aria-labelledby={nameId}
      aria-current={selected ? 'true' : undefined}
      onFocusCapture={() => !selected && onSelect(cue.id)}
    >
      <span id={nameId} className="tx-sr-only">
        {t('subtitles.cue.label', { n: index + 1, start, text: excerpt(cue.text) })}
      </span>
      <div className="tx-row">
        <LineField label={t('subtitles.cue.start')} testId="cue-start" value={start} {...timeField('startUs')} />
        <LineField label={t('subtitles.cue.end')} testId="cue-end" value={formatTimecode(cue.endUs)} {...timeField('endUs')} />
      </div>
      <TextAreaField label={t('subtitles.cue.text')} testId="cue-text" value={cue.text} maxLength={MAX_CUE_CHARS} onCommit={(text) => void editSubtitles(updateCueCommand(cue.id, { text }), cue.trackId)} />
      <div className="tx-cue-actions">
        <button type="button" aria-label={t('subtitles.cue.deleteNamed', { n: index + 1, start })} onClick={() => onDelete(cue.id)}>
          {t('subtitles.cue.delete')}
        </button>
      </div>
    </li>
  );
});
