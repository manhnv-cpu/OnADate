import { useState } from 'react';
import { Panel } from '../../app/Panel';
import { useT } from '../../i18n/i18n';
import { AboutDialog } from './AboutDialog';
import './about.css';

export function AboutPanel() {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <Panel titleKey="panel.about" className="about">
      <button type="button" onClick={() => setOpen(true)}>
        {t('about.open')}
      </button>
      {open ? <AboutDialog onClose={() => setOpen(false)} /> : null}
    </Panel>
  );
}
