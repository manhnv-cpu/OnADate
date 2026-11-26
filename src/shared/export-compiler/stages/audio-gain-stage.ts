// P11 replaces the body: volume/afade filters for a clip's gain and fades and its track's gain. Until then audio plays at unity.
import type { Clip, Track } from '../../project/project-types';

export function audioGainFilters(_clip: Clip, _track: Track): string[] {
  return [];
}
