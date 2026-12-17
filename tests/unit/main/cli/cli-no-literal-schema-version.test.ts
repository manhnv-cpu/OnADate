// T-110 raised the schema version and T-111 raises it again: nothing in the CLI or its tests may carry the number (plan constraint,
// review M2 item 2). Scans the sources by text; a `schemaVersion` taken from a fixture file or from CURRENT_SCHEMA_VERSION never matches.
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '../../../..');
const DIRS = ['src/main/cli', 'tests/unit/main/cli', 'tests/integration/cli', 'scripts/cli'];
const SELF = 'cli-no-literal-schema-version.test.ts';
const LITERAL = /schemaVersion['"]?\s*[:=]\s*\d/;

describe('cliNoLiteralSchemaVersion', () => {
  it('test_cliSources_have_no_literal_schemaVersion_number', () => {
    // Arrange
    const files = DIRS.flatMap((d) => readdirSync(join(ROOT, d)).filter((f) => /\.(ts|mjs)$/.test(f) && f !== SELF).map((f) => join(d, f)));
    expect(files.length).toBeGreaterThan(10);
    // Act
    const hits = files.filter((f) => LITERAL.test(readFileSync(join(ROOT, f), 'utf8')));
    // Assert
    expect(hits).toEqual([]);
  });
});
