import { describe, expect, it } from 'vitest';
import { summarizeSkipped } from '../../../src/main/dialog/summarize-skipped';

describe('summarizeSkipped', () => {
  it('test_summarizeSkipped_reports_count_and_lowercase_extensions_only', () => {
    // Arrange + Act
    const s = summarizeSkipped(['/Users/x/a.TXT', '/Users/x/b.txt', '/Users/x/c.mkv']);
    // Assert
    expect(s).toEqual({ count: 3, extensions: ['txt', 'mkv'] });
  });

  it('test_summarizeSkipped_extensionless_name_and_dotted_directory_leak_no_path_fragment', () => {
    // Arrange: the old code took everything after the last dot of the whole path
    const input = ['/Users/x/secret-notes', '/Users/john.doe/Documents/README', '/Users/john.doe/.hidden', '/Users/x/weird.not-an-ext!', '/Users/x/name.waytoolongextension'];
    // Act
    const s = summarizeSkipped(input);
    // Assert
    expect(s.extensions).toEqual(['(none)']);
    const logged = JSON.stringify(s).toLowerCase();
    for (const fragment of ['secret', 'notes', 'doe', 'documents', 'readme', 'users', 'hidden', 'weird', 'name', 'waytoo']) expect(logged).not.toContain(fragment);
  });

  it('test_summarizeSkipped_caps_the_number_of_distinct_extensions', () => {
    const input = Array.from({ length: 30 }, (_v, i) => `/a/f.e${i}`);
    expect(summarizeSkipped(input).extensions).toHaveLength(10);
  });
});
