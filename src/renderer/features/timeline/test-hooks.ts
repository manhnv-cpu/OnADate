// e2e hooks of this feature (compiled out unless BETO_TEST_HOOKS=1). P03 runs in parallel, so the timeline registers its own loader.
import type { ProjectV1 } from '@shared/project/project-types';
import { projectStore } from '../../state/project-store';
import { registerTestHook } from '../../test-hooks/register-test-hooks';
import { clampPxPerSecond } from './timeline-geometry';
import { timelineUi } from './timeline-ui-store';

registerTestHook('timelineLoadProject', (p) => projectStore.load(p as ProjectV1, null));
registerTestHook('timelineSetZoom', (pxPerSecond) => timelineUi.set({ pxPerSecond: clampPxPerSecond(Number(pxPerSecond)) }));
registerTestHook('timelineGetUi', () => timelineUi.get());
