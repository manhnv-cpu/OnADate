import type { FC } from 'react';
import type { ProjectV1 } from '@shared/project/project-types';
import type { Selection } from '../../state/project-store';

/** A block of the inspector contributed by a feature: `src/renderer/features/<name>/inspector-section.tsx` default-exports InspectorSection. */
export interface InspectorSection {
  id: string;
  order: number;
  appliesTo(s: Selection, p: ProjectV1): boolean;
  Component: FC<{ selection: Selection }>;
}
