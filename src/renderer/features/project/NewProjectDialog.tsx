import { useEffect, useId, useState } from 'react';
import type { FormEvent } from 'react';
import { useT } from '../../i18n/i18n';
import { useModalFocus } from '../../lib/use-modal-focus';
import { DEFAULT_PROJECT_NAME } from './create-new-project';
import { cancelNewProject, createProject } from './project-actions';
import { useProjectUi } from './project-ui-store';

export function NewProjectDialog() {
  const t = useT();
  const open = useProjectUi((s) => s.newDialogOpen);
  const [name, setName] = useState('');
  const [aspect, setAspect] = useState<'16:9' | '9:16'>('16:9');
  const [fps, setFps] = useState<30 | 60>(30);
  const titleId = useId();
  const ref = useModalFocus<HTMLFormElement>(); // before the `if (!open) return null` below: the hook follows the form in and out of the DOM

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') cancelNewProject();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    void createProject({ name, aspect, fps });
    setName('');
  };
  return (
    <div className="project-overlay project-overlay-top">
      <form ref={ref} className="project-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} onSubmit={submit}>
        <h2 id={titleId}>{t('project.new.title')}</h2>
        <label>
          {t('project.new.name')}
          <input type="text" value={name} placeholder={DEFAULT_PROJECT_NAME} maxLength={120} autoFocus onChange={(e) => setName(e.target.value)} />
        </label>
        <fieldset>
          <legend>{t('project.new.aspect')}</legend>
          <label>
            <input type="radio" name="aspect" value="16:9" checked={aspect === '16:9'} onChange={() => setAspect('16:9')} /> {t('project.new.aspect.landscape')}
          </label>
          <label>
            <input type="radio" name="aspect" value="9:16" checked={aspect === '9:16'} onChange={() => setAspect('9:16')} /> {t('project.new.aspect.portrait')}
          </label>
        </fieldset>
        <fieldset>
          <legend>{t('project.new.fps')}</legend>
          <label>
            <input type="radio" name="fps" value="30" checked={fps === 30} onChange={() => setFps(30)} /> 30
          </label>
          <label>
            <input type="radio" name="fps" value="60" checked={fps === 60} onChange={() => setFps(60)} /> 60
          </label>
        </fieldset>
        <div className="project-dialog-actions">
          <button type="button" onClick={cancelNewProject}>
            {t('project.cancel')}
          </button>
          <button type="submit">{t('project.new.create')}</button>
        </div>
      </form>
    </div>
  );
}
