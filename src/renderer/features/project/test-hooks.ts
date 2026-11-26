// e2e hooks of this feature (compiled out unless BETO_TEST_HOOKS=1). `loadProject` is registered by main.tsx (P01).
import { projectStore } from '../../state/project-store';
import { registerTestHook } from '../../test-hooks/register-test-hooks';
import { projectUi } from './project-ui-store';

registerTestHook('getProject', () => projectStore.getState().project);
registerTestHook('lastAutosaveAt', () => projectUi.get().lastAutosaveAt);
/** The only edit P03 can make by itself (rename); lets e2e dirty a project without the timeline. Returns the command result. */
registerTestHook('renameProject', (name) => projectStore.apply({ label: 'rename project', run: (draft) => void (draft.name = String(name)) }));
