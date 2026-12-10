// Settings (P14h): language, cache limit with usage and "Clear cache", autosave interval, default export quality. No theme switch (D2: one
// dark theme). Every change is saved at once through settings:set (selects: on change; number fields: on Enter or when the field loses
// focus). A value that is not valid is flagged (aria-invalid + a sentence under the field) and not sent; a failed save puts the stored value back and
// raises a toast. Saving one field resets only that field's draft: an invalid draft of another field stays as typed, flagged (T-089).
import { createPortal } from 'react-dom';
import { useEffect, useId, useRef, useState } from 'react';
import type { AppSettings, ExportQuality } from '@shared/project/project-types';
import { Icon } from '../../app/icons';
import { getLocale, useT } from '../../i18n/i18n';
import { useModalFocus } from '../../lib/use-modal-focus';
import { clearCache, loadCacheUsage, loadSettings, saveLocale, saveSettings } from './settings-actions';
import { MAX_AUTOSAVE_SEC, MAX_CACHE_LIMIT_GB, MIN_AUTOSAVE_SEC, MIN_CACHE_LIMIT_GB, formatBytes, formatCacheLimitGb, parseAutosaveSec, parseCacheLimitGb } from './settings-model';

const QUALITIES: readonly ExportQuality[] = [0, 1, 2];
const QUALITY_KEY = ['export.quality.low', 'export.quality.standard', 'export.quality.high'] as const;
/** main trims the cache right after a limit change; the usage line is read again once that has had time to run. */
const USAGE_REFRESH_MS = 700;

type Usage = { bytes: number; limitBytes: number };
type Field = 'limit' | 'autosave';

/** aria-describedby of a text field: its sentence of error (when flagged) and its hint. */
const describedBy = (base: string, invalid: boolean): string => (invalid ? `${base}-error ${base}-hint` : `${base}-hint`);

/** The reason a value was refused, in words and with an icon: the red border alone is colour only (WCAG 1.4.1, 3.3.1). */
function FieldError({ id, text }: { id: string; text: string }) {
  return (
    <span id={id} className="settings-error" role="alert" data-testid={id}>
      <Icon name="warn" />
      {text}
    </span>
  );
}

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const locale = getLocale();
  const titleId = useId();
  const ref = useModalFocus<HTMLDivElement>();
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [failed, setFailed] = useState(false);
  const [usage, setUsage] = useState<Usage | null>(null);
  // What the user is typing; null = show the stored value (so a language switch re-formats "1,5" / "1.5" by itself).
  const [limitDraft, setLimitDraft] = useState<string | null>(null);
  const [autosaveDraft, setAutosaveDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState({ limit: false, autosave: false });
  const [freed, setFreed] = useState<number | null>(null);
  const [clearing, setClearing] = useState(false);
  const live = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const refreshUsage = async (): Promise<void> => {
    const u = await loadCacheUsage();
    if (live.current && u) setUsage(u);
  };

  useEffect(() => {
    live.current = true;
    void loadSettings().then((s) => {
      if (!live.current) return;
      if (s) setSettings(s);
      else setFailed(true);
    });
    void refreshUsage();
    return () => {
      live.current = false;
      clearTimeout(timer.current);
    };
  }, []);

  // One listener for the dialog's life; the ref always holds the latest onClose.
  const onCloseRef = useRef(onClose);
  useEffect(() => void (onCloseRef.current = onClose));
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent): void => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /** `field`: the text field this save belongs to; its draft and flag are reset (saved: the stored value; not saved: the stored value comes back). Others stay. */
  const save = async (patch: Partial<AppSettings>, field?: Field): Promise<void> => {
    const stored = await saveSettings(patch);
    if (!live.current) return;
    if (stored) setSettings(stored);
    if (field === 'limit') setLimitDraft(null);
    if (field === 'autosave') setAutosaveDraft(null);
    if (field) setInvalid((v) => ({ ...v, [field]: false }));
  };
  const commitLimit = (): void => {
    if (limitDraft === null) return;
    const bytes = parseCacheLimitGb(limitDraft);
    setInvalid((v) => ({ ...v, limit: bytes === null }));
    if (bytes === settings?.cacheLimitBytes) setLimitDraft(null);
    if (bytes === null || bytes === settings?.cacheLimitBytes) return;
    void save({ cacheLimitBytes: bytes }, 'limit').then(() => {
      void refreshUsage();
      timer.current = setTimeout(() => void refreshUsage(), USAGE_REFRESH_MS);
    });
  };
  const commitAutosave = (): void => {
    if (autosaveDraft === null) return;
    const sec = parseAutosaveSec(autosaveDraft);
    setInvalid((v) => ({ ...v, autosave: sec === null }));
    if (sec === settings?.autosaveIntervalSec) setAutosaveDraft(null);
    if (sec !== null && sec !== settings?.autosaveIntervalSec) void save({ autosaveIntervalSec: sec }, 'autosave');
  };
  const onClear = async (): Promise<void> => {
    setClearing(true);
    setFreed(null);
    const bytes = await clearCache();
    if (!live.current) return;
    setClearing(false);
    setFreed(bytes);
    await refreshUsage();
  };

  return createPortal(
    <div className="settings-overlay">
      <div ref={ref} className="settings-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} data-testid="settings-dialog">
        <h2 id={titleId}>{t('settings.title')}</h2>
        {failed && <p role="alert">{t('settings.loadError')}</p>}
        {settings === null && !failed && <p>{t('settings.loading')}</p>}
        {settings !== null && (
          <>
            <div className="settings-field">
              <label htmlFor="settings-language">{t('settings.language')}</label>
              <select id="settings-language" value={locale} onChange={(e) => void saveLocale(e.target.value === 'en' ? 'en' : 'vi')}>
                <option value="vi">{t('settings.language.vi')}</option>
                <option value="en">{t('settings.language.en')}</option>
              </select>
            </div>
            <div className="settings-field">
              <label htmlFor="settings-cache-limit">{t('settings.cacheLimit')}</label>
              <input id="settings-cache-limit" type="text" inputMode="decimal" value={limitDraft ?? formatCacheLimitGb(settings.cacheLimitBytes, locale)} aria-invalid={invalid.limit || undefined} aria-describedby={describedBy('settings-cache-limit', invalid.limit)} onChange={(e) => setLimitDraft(e.target.value)} onBlur={commitLimit} onKeyDown={(e) => e.key === 'Enter' && commitLimit()} />
              <span id="settings-cache-limit-hint" className="settings-hint">
                {t('settings.cacheLimitHint', { min: MIN_CACHE_LIMIT_GB, max: MAX_CACHE_LIMIT_GB })}
              </span>
              {invalid.limit && <FieldError id="settings-cache-limit-error" text={t('settings.cacheLimitError', { min: MIN_CACHE_LIMIT_GB, max: MAX_CACHE_LIMIT_GB })} />}
              <div className="settings-cache-row">
                <span data-testid="settings-cache-usage">{usage ? t('settings.cacheUsage', { used: formatBytes(usage.bytes, locale), limit: formatBytes(usage.limitBytes, locale) }) : ''}</span>
                <button type="button" disabled={clearing} onClick={() => void onClear()}>
                  {t('settings.clearCache')}
                </button>
              </div>
              <p role="status" className="settings-status">
                {freed === null ? '' : t('settings.cacheCleared', { size: formatBytes(freed, locale) })}
              </p>
            </div>
            <div className="settings-field">
              <label htmlFor="settings-autosave">{t('settings.autosave')}</label>
              <input id="settings-autosave" type="text" inputMode="numeric" value={autosaveDraft ?? String(settings.autosaveIntervalSec)} aria-invalid={invalid.autosave || undefined} aria-describedby={describedBy('settings-autosave', invalid.autosave)} onChange={(e) => setAutosaveDraft(e.target.value)} onBlur={commitAutosave} onKeyDown={(e) => e.key === 'Enter' && commitAutosave()} />
              <span id="settings-autosave-hint" className="settings-hint">
                {t('settings.autosaveHint', { min: MIN_AUTOSAVE_SEC, max: MAX_AUTOSAVE_SEC })}
              </span>
              {invalid.autosave && <FieldError id="settings-autosave-error" text={t('settings.autosaveError', { min: MIN_AUTOSAVE_SEC, max: MAX_AUTOSAVE_SEC })} />}
            </div>
            <div className="settings-field">
              <label htmlFor="settings-quality">{t('settings.defaultQuality')}</label>
              <select id="settings-quality" value={settings.defaultQuality} onChange={(e) => {
                  const q = QUALITIES.find((x) => String(x) === e.target.value);
                  if (q !== undefined) void save({ defaultQuality: q });
                }}>
                {QUALITIES.map((q) => (
                  <option key={q} value={q}>
                    {t(QUALITY_KEY[q])}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}
        <div className="settings-actions">
          <button type="button" autoFocus onClick={onClose}>
            {t('settings.close')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
