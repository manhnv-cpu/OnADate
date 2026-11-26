// The rule of audit S-01/S-04 for every filter graph the app builds: graphs are constants into which only numbers are
// inserted. Option names are plain identifiers (a leading "/" makes ffmpeg load the value from a file and echo it to stderr),
// values are numbers, "WxH" sizes or members of a small enum, never expressions. No test-only filter (C-1).
const NAME = /^[a-z][a-z0-9_]*$/;
const NUMBER = /^-?\d+(\.\d+)?$/;
const SIZE = /^\d+x\d+$/;
/** Enum values the app writes. Add here deliberately; anything else is refused. */
const ENUM_VALUES: ReadonlySet<string> = new Set(['yuv420p', 'increase']);
/** Filters that ship in the binary only for tests (scripts/ffmpeg/configure-flags.txt @test-only block). */
const TEST_ONLY_FILTERS: ReadonlySet<string> = new Set(['ssim', 'aevalsrc', 'sine', 'testsrc2', 'pan']);

/** Throws when `graph` (comma-separated `filter=name=value:name=value`) breaks the rule or uses a filter outside `allowed`. */
export function assertTypedFilterGraph(graph: string, allowed: ReadonlySet<string>): void {
  for (const part of graph.split(',')) {
    const eq = part.indexOf('=');
    const filter = eq < 0 ? part : part.slice(0, eq);
    if (!NAME.test(filter) || TEST_ONLY_FILTERS.has(filter) || !allowed.has(filter)) throw new Error(`filter "${filter}" is not allowed in app graphs`);
    for (const option of eq < 0 ? [] : part.slice(eq + 1).split(':')) {
      const at = option.indexOf('=');
      const name = at < 0 ? '' : option.slice(0, at);
      const value = at < 0 ? '' : option.slice(at + 1);
      if (!NAME.test(name)) throw new Error(`option "${option}" of ${filter} must be written name=value with a plain name`);
      if (!NUMBER.test(value) && !SIZE.test(value) && !ENUM_VALUES.has(value)) throw new Error(`value of ${filter}:${name} is not a number, size or known enum`);
    }
  }
}
