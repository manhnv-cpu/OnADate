import { useId } from 'react';
import { useT } from '../../i18n/i18n';
import { useProjectStore } from '../../state/project-store';
import { exportFlow } from './export-actions';
import { ExportProgress } from './ExportProgress';
import { presetLabel, presetsForAspect } from './export-model';
import { exportUi, useExportUi } from './export-ui-store';
import type { ExportQuality } from '@shared/project/project-types';

const QUALITIES: readonly ExportQuality[] = [0, 1, 2];
const QUALITY_KEY = ['export.quality.low', 'export.quality.standard', 'export.quality.high'] as const;

/** Choices for one export. Nothing is written before the user picks a file name in the save dialog; an existing file is replaced only after a second "yes". */
export function ExportDialog() {
  const t = useT();
  const titleId = useId();
  const aspect = useProjectStore((s) => s.project?.settings.aspect ?? '16:9');
  const { settings, run, starting, confirmOverwrite } = useExportUi((s) => s);
  const running = run.phase === 'running' || starting;
  const set = (patch: Partial<typeof settings>): void => exportUi.set({ settings: { ...settings, ...patch } });
  return (
    <div className="export-overlay">
      <section className="export-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} data-testid="export-dialog" onKeyDown={(e) => e.key === 'Escape' && exportFlow.close()}>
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
          <button type="button" data-testid="export-start" autoFocus disabled={running || confirmOverwrite !== null} onClick={() => void exportFlow.start()}>
            {t('export.start')}
          </button>
          <button type="button" data-testid="export-close" onClick={() => exportFlow.close()}>
            {t('export.close')}
          </button>
        </div>
      </section>
    </div>
  );
}
