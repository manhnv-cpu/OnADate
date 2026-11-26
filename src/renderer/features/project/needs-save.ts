import type { ProjectState } from '../../state/project-store';

/** True when closing or replacing the open project would lose edits (a pristine new project has nothing to lose). */
export function needsSave(s: Pick<ProjectState, 'project' | 'dirty'>): boolean {
  return s.project !== null && s.dirty;
}
