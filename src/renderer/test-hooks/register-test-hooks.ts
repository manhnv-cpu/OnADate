// Renderer hooks for e2e tests. Compiled out unless the build ran with BETO_TEST_HOOKS=1 (see main-test-hooks.ts).
type Hook = (...args: unknown[]) => unknown;

export function registerTestHook(name: string, fn: Hook): void {
  if (__TEST_HOOKS__) {
    window.__betoTest = { ...window.__betoTest, [name]: fn };
  }
}
