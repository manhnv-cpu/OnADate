// Vietnamese wording of the subtitle feature (fix round 1): a cue is "câu phụ đề"; "dòng" names only a line of the SRT file (owner
// decision D4), and the toolbar says "Nhập SRT" / "Xuất SRT" like the app's other actions (UI review M1).
import { describe, expect, it } from 'vitest';
import { catalog } from '../../../../src/renderer/i18n/i18n';

const subtitleKeys = Object.keys(catalog.vi).filter((k) => k.startsWith('subtitles.'));
/** Messages that talk about a line of the file (line numbers, the time line of an SRT block). "Dòng thời gian" is the timeline. */
const FILE_LINE_KEYS = ['subtitles.warning.line', 'subtitles.error.SRT_PARSE_ERROR'];

describe('subtitleCopy', () => {
  it('test_subtitleCopy_vi_uses_dong_only_for_lines_of_the_file', () => {
    // Act
    const usingDong = subtitleKeys.filter((k) => /dòng(?! thời gian)/i.test(catalog.vi[k] ?? ''));
    // Assert
    expect(usingDong.sort()).toEqual([...FILE_LINE_KEYS].sort());
  });

  it('test_subtitleCopy_toolbar_labels_are_vietnamese_in_vi', () => {
    expect([catalog.vi['subtitles.import'], catalog.vi['subtitles.export']]).toEqual(['Nhập SRT', 'Xuất SRT']);
  });
});
