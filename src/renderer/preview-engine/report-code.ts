// The only place the preview writes to the console: an error CODE, never a path, url, message or project data. Each code is
// written once per engine, so a failing frame loop cannot flood the log.
export function createCodeReporter(): (code: string) => void {
  const seen = new Set<string>();
  return (code) => {
    if (seen.has(code)) return;
    seen.add(code);
    // eslint-disable-next-line no-console -- codes only, once each
    console.warn(`[preview] ${code}`);
  };
}
