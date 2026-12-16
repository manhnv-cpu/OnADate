// i18n key of the radio label of each project aspect in the new-project dialog (catalogs: locales/{vi,en}.json).
import type { ProjectAspect } from '@shared/project/project-aspects';

const KEYS: Readonly<Record<ProjectAspect, string>> = {
  '16:9': 'project.new.aspect.landscape',
  '9:16': 'project.new.aspect.portrait',
  '4:3': 'project.new.aspect.classic43',
  '1:1': 'project.new.aspect.square',
  '4:5': 'project.new.aspect.portrait45',
};

export const aspectLabelKey = (aspect: ProjectAspect): string => KEYS[aspect];
