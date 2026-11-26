// Main-process hooks for e2e tests. Compiled out unless the build ran with BETO_TEST_HOOKS=1 (AC-039 security check:
// `rg -l __betoTest out/` must print nothing after a normal build).
type Hook = (...args: unknown[]) => unknown;

export function registerMainTestHook(name: string, fn: Hook): void {
  if (__TEST_HOOKS__) {
    const g = globalThis as { __betoMainTest?: Record<string, Hook> };
    g.__betoMainTest = { ...g.__betoMainTest, [name]: fn };
  }
}
