// Version, FFmpeg facts and licence table (AC-034). Opened from the status bar, closed by the button or Escape. Paths and URLs are
// plain selectable text, not links: window.open is blocked (src/main/security/web-contents-hardening.ts).
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../../api';
import { useT } from '../../i18n/i18n';
import { useModalFocus } from '../../lib/use-modal-focus';
import { FFMPEG_SOURCE_SHA256, FFMPEG_SOURCE_URL, LICENCE_ROWS } from './about-licences';
import { loadAboutInfo } from './load-about-info';
import type { AboutInfoState, AppInfo } from './load-about-info';

export function AboutDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const titleId = useId();
  const ref = useModalFocus<HTMLDivElement>();
  const [info, setInfo] = useState<AboutInfoState | null>(null);

  useEffect(() => {
    let live = true;
    void loadAboutInfo(() => api.invoke('app:getInfo', {})).then((state) => {
      if (live) setInfo(state);
    });
    return () => {
      live = false;
    };
  }, []);

  // The listener is registered once; the ref always holds the latest onClose (the parent passes a new arrow every render).
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return createPortal(
    <div className="about-overlay">
      <div ref={ref} className="about-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <h2 id={titleId}>{t('about.title')}</h2>
        {info === null ? <p>{t('about.loading')}</p> : info.ok ? <Facts data={info.data} /> : <p role="alert">{t('about.error', { code: info.code })}</p>}
        <h3>{t('about.licences')}</h3>
        <p>{t('about.lgplNotice')}</p>
        <dl className="about-facts">
          <dt>{t('about.sourceUrl')}</dt>
          <dd>{FFMPEG_SOURCE_URL}</dd>
          <dt>{t('about.sourceSha')}</dt>
          <dd>{FFMPEG_SOURCE_SHA256}</dd>
        </dl>
        <div className="about-table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t('about.col.name')}</th>
                <th>{t('about.col.licence')}</th>
                <th>{t('about.col.file')}</th>
              </tr>
            </thead>
            <tbody>
              {LICENCE_ROWS.map((row) => (
                <tr key={row.name}>
                  <td>{row.name}</td>
                  <td>{row.licence}</td>
                  <td>{row.file ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="about-actions">
          <button type="button" autoFocus onClick={onClose}>
            {t('about.close')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function Facts({ data }: { data: AppInfo }) {
  const t = useT();
  return (
    <>
      <dl className="about-facts">
        <dt>{t('about.version')}</dt>
        <dd>{data.appVersion}</dd>
        <dt>{t('about.contract')}</dt>
        <dd>{data.ipcContractVersion}</dd>
        <dt>{t('about.ffmpeg')}</dt>
        <dd>{data.ffmpegVersion}</dd>
        <dt>{t('about.licensesDir')}</dt>
        <dd>{data.licensesDir}</dd>
      </dl>
      <h3>{t('about.configure')}</h3>
      <pre className="about-configure">{data.ffmpegBuildconf}</pre>
    </>
  );
}
