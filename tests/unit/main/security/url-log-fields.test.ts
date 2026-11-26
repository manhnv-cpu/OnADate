// L-d (review 261115): a hostile page controls the host it navigates to; the logged host is capped.
import { describe, expect, it } from 'vitest';
import { urlLogFields } from '../../../../src/main/security/url-log-fields';

describe('urlLogFields', () => {
  it('test_urlLogFields_host_is_capped_at_253_characters', () => {
    // Arrange: 300-char host (4 labels of 60 + dots stay under the URL parser's own limits)
    const host = `${'a'.repeat(60)}.${'b'.repeat(60)}.${'c'.repeat(60)}.${'d'.repeat(60)}.${'e'.repeat(55)}.example`;
    // Act
    const fields = urlLogFields(`https://${host}/p`);
    // Assert
    expect(host.length).toBeGreaterThan(253);
    expect(fields.host).toHaveLength(253);
    expect(host.startsWith(fields.host ?? '?')).toBe(true);
  });

  it('test_urlLogFields_short_host_is_logged_whole_with_its_port', () => {
    // Arrange + Act + Assert
    expect(urlLogFields('http://localhost:5173/x?y=1')).toEqual({ scheme: 'http:', host: 'localhost:5173' });
  });
});
