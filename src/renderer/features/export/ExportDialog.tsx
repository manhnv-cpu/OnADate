import { useEffect, useId } from 'react';
import { api } from '../../api';
import { useT } from '../../i18n/i18n';
import { useModalFocus } from '../../lib/use-modal-focus';
import { useProjectStore } from '../../state/project-store';
import { exportFlow } from './export-actions';
import { ExportProgress } from './ExportProgress';
import { presetLabel, presetsForAspect } from './export-model';
import { exportUi, useExportUi } from './export-ui-store';
import type { ExportQuality } from '@shared/project/project-types';

const QUALITIES: readonly ExportQuality[] = [0, 1, 2];
// Same look as `button:disabled` (app.css) for a button that is busy but keeps focus.
const BUSY_STYLE = { opacity: 0.45 } as const;
const QUALITY_KEY = ['export.quality.low', 'export.quality.standard', 'export.quality.high'] as const;

/** Choices for one export. Nothing is written before the user picks a file name in the save dialog; an existing file is replaced only after a second "yes". */
export function ExportDialog() {
  const t = useT();
  const titleId = useId();
  const ref = useModalFocus<HTMLElement>();
  const aspect = useProjectStore((s) => s.project?.settings.aspect ?? '16:9');
  const { settings, run, starting, confirmOverwrite } = useExportUi((s) => s);
  const running = run.phase === 'running' || starting;
  // The saved default quality (Settings) is the first choice of a project that has no usable last export; the user's own pick wins
  // over it, and a dialog that reopens on a running export keeps what that export was started with. Never written back.
  const remembers = useProjectStore((s) => s.project?.lastExport != null && presetsForAspect(aspect).includes(s.project.lastExport.presetId));
  useEffect(() => {
    if (remembers || exportUi.get().run.phase !== 'idle') return;
    const shown = exportUi.get().settings.quality;
    let live = true;
    void api.invoke('settings:get', {}).then((r) => {
      const now = exportUi.get();
      if (live && r.ok && now.run.phase === 'idle' && now.settings.quality === shown) exportUi.set({ settings: { ...now.settings, quality: r.data.defaultQuality } });
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opening: the dialog mounts when it opens
  }, []);
  const set = (patch: Partial<typeof settings>): void => exportUi.set({ settings: { ...settings, ...patch } });
  return (
    <div className="export-overlay">
      <section ref={ref} className="export-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} data-testid="export-dialog" onKeyDown={(e) => e.key === 'Escape' && exportFlow.close()}>
        <h2 id={titleId}>{t('export.title')}</h2>
        <fieldset disabled={running}>
          <legend>{t('export.preset')}</legend>
          {presetsForAspect(aspect).map((id) => (
            <label key={id} className="export-choice">
              <input type="radio" name="export-preset" checked={settings.presetId === id} onChange={() => set({ presetId: id })} />
              {t(`export.preset.${id}`, { size: presetLabel(id) })}
            </label>
          ))}
        </fieldset>
        <fieldset disabled={running}>
          <legend>{t('export.quality')}</legend>
          {QUALITIES.map((q) => (
            <label key={q} className="export-choice">
              <input type="radio" name="export-quality" checked={settings.quality === q} onChange={() => set({ quality: q })} />
              {t(QUALITY_KEY[q])}
            </label>
          ))}
        </fieldset>
        <label className="export-choice">
          <input type="checkbox" disabled={running} checked={settings.burnSubtitles} onChange={(e) => set({ burnSubtitles: e.target.checked })} />
          {t('export.burnSubtitles')}
        </label>
        {confirmOverwrite !== null && (
          <div role="alertdialog" aria-label={t('export.overwrite.title')} className="export-overwrite" data-testid="export-overwrite">
            <span>{t('export.overwrite.body')}</span>
            <div className="export-actions">
              <button type="button" autoFocus data-testid="export-overwrite-yes" onClick={() => void exportFlow.confirmOverwrite()}>
                {t('export.overwrite.yes')}
              </button>
              <button type="button" onClick={() => exportFlow.declineOverwrite()}>
                {t('export.overwrite.no')}
              </button>
            </div>
          </div>
        )}
        <ExportProgress />
        <div className="export-actions">
          {/* N1: while starting/running "Xuất" stays focusable (aria-disabled, the click does nothing): `disabled` drops keyboard focus */}
          <button type="button" data-testid="export-close" onClick={() => exportFlow.close()}>
            {t('export.close')}
          </button>
          <button
            type="button"
            className="btn-pri"
            data-testid="export-start"
            autoFocus
            disabled={confirmOverwrite !== null}
            aria-disabled={running || undefined}
            style={running ? BUSY_STYLE : undefined}
            onClick={() => {
              if (!running) void exportFlow.start();
            }}
          >
            {t('export.start')}
          </button>
        </div>
      </section>
    </div>
  );
}
