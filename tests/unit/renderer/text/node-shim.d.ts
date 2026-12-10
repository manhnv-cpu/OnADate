// tests/unit/renderer is compiled with the browser typings only (tsconfig.web.json: no @types/node). These tests read the bundled
// fonts from disk, so the few Node calls they make are declared here instead of adding Node typings to the whole renderer program.
declare module 'node:fs' {
  export function readFileSync(path: URL | string): Uint8Array;
  export function readdirSync(path: URL | string): string[];
}
declare module 'node:crypto' {
  export function createHash(algorithm: 'sha256'): { update(data: Uint8Array): { digest(encoding: 'hex'): string } };
}
