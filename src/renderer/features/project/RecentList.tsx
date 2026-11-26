import { useT } from '../../i18n/i18n';
import { openProjectPath, removeRecent } from './project-actions';
import { useProjectUi } from './project-ui-store';

export function RecentList() {
  const t = useT();
  const recent = useProjectUi((s) => s.recent);
  if (recent.length === 0) return <p className="muted">{t('project.recent.empty')}</p>;
  return (
    <ul className="project-recent" aria-label={t('project.recent.title')}>
      {recent.map((item) => (
        <li key={item.path} data-exists={item.exists === false ? 'false' : 'true'}>
          <button type="button" className="project-recent-open" disabled={item.exists === false} onClick={() => void openProjectPath(item.path)}>
            <span className="project-recent-name">{item.name}</span>
            <span className="muted project-recent-path">{item.path}</span>
          </button>
          {item.exists === false && <span className="project-recent-missing">{t('project.recent.notFound')}</span>}
          <button type="button" onClick={() => void removeRecent(item.path)} aria-label={t('project.recent.remove', { name: item.name })}>
            {t('project.recent.removeShort')}
          </button>
        </li>
      ))}
    </ul>
  );
}
