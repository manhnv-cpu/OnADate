// The engine mounted by the preview panel, for the test hooks (and nothing else: release code never reads it).
import type { PreviewEngineHandle } from '../../preview-engine/preview-engine';

interface Mounted {
  engine: PreviewEngineHandle;
  /** Tells the panel's playhead bridge that the store already holds `us`, so the store change is not mistaken for a user seek. */
  markSynced(us: number): void;
}
let mounted: Mounted | null = null;

export const setMountedEngine = (m: Mounted | null): void => {
  mounted = m;
};
export const getMountedEngine = (): Mounted | null => mounted;
