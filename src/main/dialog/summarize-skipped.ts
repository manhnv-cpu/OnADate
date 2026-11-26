// What the log may say about skipped files: how many and which extensions, never a name or any part of a path.
export interface SkippedSummary {
  count: number;
  extensions: string[];
}

const SAFE_EXTENSION = /^[a-z0-9]{1,8}$/;

function extensionOf(path: string): string {
  const name = path.slice(path.lastIndexOf('/') + 1);
  const dot = name.lastIndexOf('.');
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
  return SAFE_EXTENSION.test(ext) ? ext : '(none)';
}

export function summarizeSkipped(skipped: readonly string[]): SkippedSummary {
  return { count: skipped.length, extensions: [...new Set(skipped.map(extensionOf))].slice(0, 10) };
}
