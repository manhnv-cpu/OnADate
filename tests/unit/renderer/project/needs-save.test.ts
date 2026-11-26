import { describe, expect, it } from 'vitest';
import { needsSave } from '../../../../src/renderer/features/project/needs-save';
import { makeProject } from '../../../support/project-builder';

describe('needsSave', () => {
  it('test_needsSave_no_project_is_false', () => {
    expect(needsSave({ project: null, dirty: true })).toBe(false);
  });
  it('test_needsSave_saved_clean_project_is_false', () => {
    expect(needsSave({ project: makeProject(), dirty: false })).toBe(false);
  });
  it('test_needsSave_dirty_project_is_true', () => {
    expect(needsSave({ project: makeProject(), dirty: true })).toBe(true);
  });
  it('test_needsSave_pristine_new_project_is_false_so_open_and_new_do_not_nag', () => {
    expect(needsSave({ project: makeProject(), dirty: false })).toBe(false);
  });
  it('test_needsSave_edited_new_project_is_true', () => {
    expect(needsSave({ project: makeProject(), dirty: true })).toBe(true);
  });
});
