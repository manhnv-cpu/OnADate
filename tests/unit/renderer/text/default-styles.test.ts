// One default subtitle look (code review L1). The renderer's text code reads DEFAULT_SUBTITLE_STYLE from default-styles.ts; two copies
// outside this phase's files (timeline-commands.ts, create-new-project.ts) are pinned to it here until they import it.
import { describe, expect, it } from 'vitest';
import { createNewProject } from '../../../../src/renderer/features/project/create-new-project';
import { addTrackCommand } from '../../../../src/renderer/features/timeline/commands/timeline-commands';
import { createProjectStore } from '../../../../src/renderer/state/project-store';
import { DEFAULT_SUBTITLE_STYLE } from '../../../../src/renderer/text-rasterizer/default-styles';

describe('defaultStyles', () => {
  it('test_defaultStyles_new_project_and_new_track_subtitle_style_equal_the_one_default', () => {
    // Arrange: a new project, and a subtitle track added to it on the timeline
    const project = createNewProject({ name: 'p', aspect: '16:9', fps: 30 });
    const store = createProjectStore();
    store.load(project, null);
    // Act
    store.apply(addTrackCommand('subtitle'));
    // Assert: every subtitle track of the project has exactly the default the preview and export fall back to
    const styles = store.getState().project?.tracks.filter((t) => t.kind === 'subtitle').map((t) => t.subtitleStyle) ?? [];
    expect(styles).toHaveLength(2);
    expect(styles).toEqual([DEFAULT_SUBTITLE_STYLE, DEFAULT_SUBTITLE_STYLE]);
  });
});
