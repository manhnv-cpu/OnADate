import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '../../i18n/i18n';
import { projectStore, useProjectStore } from '../../state/project-store';
import '../text/text.css';
import { CueRow } from './CueRow';
import { editSubtitles, subtitleFlow } from './subtitle-actions';
import { deleteCueCommand } from './subtitle-commands';

const PAGE = 100;
/** Where the keyboard focus goes after the next render: a field of a cue row, or the list heading (`cueId` null). */
type PendingFocus = { cueId: string | null; field: 'cue-start' | 'cue-text'; selectAll?: boolean };

/**
 * The cues of one subtitle track in time order, editable. Long lists show a page at a time (a 20 000-cue file must not mount 20 000 rows).
 * Focus never falls to the page after a delete or an add (UI review M7): it goes to the next row (else the previous one, else the
 * heading), and to the text of a new cue.
 */
export function CueListEditor({ trackId, selectedCueId }: { trackId: string; selectedCueId: string | null }) {
  const t = useT();
  const all = useProjectStore((s) => s.project?.subtitleCues);
  const cues = useMemo(() => (all ?? []).filter((c) => c.trackId === trackId).sort((a, b) => a.startUs - b.startUs), [all, trackId]);
  const [limit, setLimit] = useState(PAGE);
  const listRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const pendingFocus = useRef<PendingFocus | null>(null);
  const cuesRef = useRef(cues);
  useEffect(() => {
    cuesRef.current = cues;
    const p = pendingFocus.current;
    if (p === null) return;
    pendingFocus.current = null;
    const target = p.cueId === null ? headingRef.current : listRef.current?.querySelector<HTMLElement>(`[data-cue-id="${CSS.escape(p.cueId)}"] [data-testid="${p.field}"]`);
    target?.focus();
    // N5: a new cue's placeholder text is selected, so typing replaces "Phụ đề mới"
    if (p.selectAll && target instanceof HTMLTextAreaElement) target.select();
  });
  const selectedIndex = selectedCueId === null ? -1 : cues.findIndex((c) => c.id === selectedCueId);
  const shown = Math.min(cues.length, Math.max(limit, selectedIndex + 1)); // the selected cue is always in the list
  const select = useCallback((id: string): void => projectStore.select({ kind: 'subtitleCue', id }), []);
  const remove = useCallback(
    (id: string): void => {
      const list = cuesRef.current;
      const at = list.findIndex((c) => c.id === id);
      const next = list[at + 1] ?? list[at - 1];
      // select the neighbour first: the store drops a selection whose cue is gone, and the inspector would close under the focus
      projectStore.select(next ? { kind: 'subtitleCue', id: next.id } : { kind: 'track', id: trackId });
      pendingFocus.current = { cueId: next?.id ?? null, field: 'cue-start' };
      if (!editSubtitles(deleteCueCommand(id), trackId).ok) pendingFocus.current = null;
    },
    [trackId],
  );
  const add = (): void => {
    const id = subtitleFlow.addCue(t('subtitles.cue.new'));
    if (id !== null) pendingFocus.current = { cueId: id, field: 'cue-text', selectAll: true };
  };
  const rest = cues.length - shown;
  return (
    <div className="tx-cues" data-testid="cue-list" ref={listRef}>
      <h4 ref={headingRef} tabIndex={-1} data-testid="cue-list-heading">
        {t('subtitles.cues.title', { count: cues.length })}
      </h4>
      <button type="button" onClick={add}>
        {t('subtitles.cue.add')}
      </button>
      {cues.length === 0 && <p className="muted">{t('subtitles.cues.empty')}</p>}
      <ul className="tx-cue-list">
        {cues.slice(0, shown).map((c, index) => (
          <CueRow key={c.id} cue={c} index={index} selected={c.id === selectedCueId} onSelect={select} onDelete={remove} />
        ))}
      </ul>
      {rest > 0 && (
        <button type="button" onClick={() => setLimit(shown + PAGE)}>
          {t('subtitles.cues.more', { page: Math.min(PAGE, rest), rest })}
        </button>
      )}
    </div>
  );
}
