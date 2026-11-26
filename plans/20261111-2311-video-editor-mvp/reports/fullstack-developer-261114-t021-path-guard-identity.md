## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261114-t021-path-guard-identity.md
- Phase: T-021 path guard identity by dev:ino · Plan: plans/20261111-2311-video-editor-mvp · Status: completed
- Tasks: T-021: done (S-02 and the helper for S-03 shipped; P08 call sites not started, `export:start` does not exist yet)
- Files changed (all within OWNED: yes; src/main/dialog untouched):
  - src/main/security/file-identity.ts (new, 34)
  - src/main/security/path-guard.ts (+16/-3, now 150)
  - tests/unit/main/file-identity.test.ts (new, 86)
  - tests/unit/main/path-guard-identity.test.ts (new, 182)
  - tests/e2e/security/path-guard-identity.spec.ts (new, 82)
- Typecheck: `npm run typecheck` exit 0 · Tests: `npm run test:unit` exit 0, 24 files / 233 tests passed; `env -u ELECTRON_RUN_AS_NODE npm run test:e2e` exit 0, 46 passed · Lint: `npm run lint` exit 0 · Not run: `npm run build` (as instructed). Note: test:e2e leaves a BETO_TEST_HOOKS build in `out/`; PM must rebuild without hooks.
- RED evidence:
  - Unit: `tests/unit/main/path-guard-identity.test.ts` 12 of 17 failed before impl (e.g. `isReadInput_case_variant...`, `hard_link...`, `write_granted_first_then_read_granted...`, `saveTarget_case_variant...`); `file-identity.test.ts` failed with "Cannot find module .../file-identity". After impl: 17/17 and 146/146 in tests/unit/main.
  - E2E: with the old `isReadInput` temporarily restored, 4 of 5 in `path-guard-identity.spec.ts` failed (hard link, case, NFC/NFD, write-then-import), the unrelated-name control passed. New code restored (diffed identical) and the full e2e then passed.
- Contract (main-internal, not IPC): `src/main/security/file-identity.ts` exports
  - `fileIdentity(path): string | null` (`"<dev>:<ino>"`, bigint stat, null when missing/dangling/unusable)
  - `sameFileIdentity(a, b): boolean`
  - `isInputIdentity(path, inputPaths: Iterable<string>): boolean`
  - `path-guard.ts` public API is unchanged (`isReadInput` keeps its signature).
- Late note: a re-run after the last comment-only edit to path-guard.ts showed lint exit 1 (`src/main/ffmpeg/ffmpeg-spawn-policy.ts:54` no-useless-escape) and 1 unit failure (`tests/unit/main/jobs/ffmpeg-spawn-policy.test.ts`, expects `main/ffmpeg/spawn-ffmpeg.ts`); both are in another dev's in-progress P04 files, not mine. Before that edit lint/typecheck/unit/e2e were all exit 0 (numbers above). My own files: eslint exit 0, 3 related unit files pass.
- Rulings:
  - Ruling: `fileIdentity` uses `statSync` (follows symlinks), not `lstat` as the brief said · because a standalone helper must treat `out.mp4 -> source.mp4` as the source; for canonical paths (no links left) the two are identical · cost if wrong: none for guard callers, a symlink-aware answer for P08.
  - Ruling: `isReadInput` no longer excludes write-granted files · because requirement 2 / S-03 needs write-first-then-read to be an input; a write-only target is still false (existing test unchanged and green) · cost if wrong: a file that is both read- and write-granted can no longer be re-picked in `dialog:saveExport`; `dialog:saveProject` passes `() => false` so project save-back is unaffected (e2e green).
  - Ruling: `isReadInput` = target exists AND (canonical string granted OR dev:ino recorded at grant OR dev:ino of a currently granted path) · because rename-after-grant, replace-at-path and grant-before-create must all stay inputs; the string match only applies when the target exists, so a granted-but-missing path is not an input (per requirement 1) · cost if wrong: O(granted files) stat calls per save dialog, negligible.
  - Ruling: unit and e2e aliasing tests for case and NFC/NFD use `it.skipIf` on a probe of the volume (the e2e spec has no skip, macOS only) · because a case-sensitive CI volume cannot alias · cost if wrong: on APFS they always run (they did here).
- Needs outside OWNED: none. P08 consumer snippet (no code outside OWNED written):
  - at `export:start`: `if (isInputIdentity(outputCanonical, jobInputCanonicals)) return fail('EXPORT_OUTPUT_EXISTS', ..., { reason: 'is-input' })`
  - repeat right before the `.part` -> target rename. Import from `src/main/security/file-identity`. A missing output is false by design (nothing to overwrite).
- Unblocks: P08 S-03 step; closes review T-020 M2 and audit S-02 once re-reviewed.
- Deferred / known gaps:
  - Read side unchanged: `resolveAllowed` still string-based, so a case-variant path is denied (fail closed, usability only, per audit).
  - Identity is checked at one moment (TOCTOU window between check and rename remains; P08's second check at rename shrinks it, an open-fd compare would close it).
  - Grants recorded only for exact read files; read-granted directories are not input lists (unchanged).
  - Type-safety scan: only a false positive on the word "as any" in a comment (reworded) and one pre-existing `as NodeJS.ErrnoException`.

## Unresolved questions
1. Should P08 compare identity by open fd (fstat of the opened output/inputs) rather than by path at the rename step?
   - Khuyến nghị: path-based `isInputIdentity` at `export:start` and before rename is enough for MVP; revisit with fstat only if the audit wants a TOCTOU close.
   - Hệ quả nếu chọn sai: a local attacker with write access to the target directory could swap a hard link between check and rename; low reach for a single-user desktop app.
   - Độ tin cậy: medium.
2. Is the behaviour change "a file that is both read- and write-granted is an input for `dialog:saveExport`" acceptable for a re-export to a file the user also imported?
   - Khuyến nghị: yes, it is exactly S-03; a re-edit flow should export to a new name.
   - Hệ quả nếu chọn sai: if product wants "export over my own previous output that I re-imported", it will be refused with EXPORT_OUTPUT_EXISTS/is-input and needs a UX decision.
   - Độ tin cậy: high.
