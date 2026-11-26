## Verdict
- Critical issues: 0
- Risk: low
- Secret scan: not run (scanner not requested for this scoped review; no secrets in the 34-line `file-identity.ts` or the 16-line `path-guard.ts` change, read in full)
- Typecheck: not run in full. `tsc -p tsconfig.node.json` exits 2 with 19 errors, none in the T-021 files; the ones I looked at are `tests/unit/main/jobs/job-runner.test.ts` (module `src/main/jobs/job-runner` missing, the P04 dev's in-progress work). No error mentions security, dialog, path-guard or save-target.
- Lint: pass, scoped (`npx eslint src/main/security tests/unit/main/file-identity.test.ts tests/unit/main/path-guard-identity.test.ts tests/e2e/security/path-guard-identity.spec.ts`, exit 0)
- Build: not run (told not to). The e2e run below used the existing `out/` (built 11:38, contains `readIdentities`, so it includes the T-021 code); I did not rebuild it. PM still rebuilds without test hooks.
- Tests: unit 62/62, 0 skipped (`npx vitest run --project unit` on file-identity, path-guard-identity, path-guard, save-target; exit 0) · e2e 46/46 (`env -u ELECTRON_RUN_AS_NODE npx playwright test tests/e2e/security --project=e2e`, exit 0; this works without the build script and ran the 5 new specs)
- Handoffs: none (the audit's S-03 consumer is already a P08 task: `phase-08-security-requirements.md:20,65`)
- Plan tasks: 1/1 (T-021), missing: none. P08 call sites are not started by design.

## Scope
- Files reviewed: `src/main/security/file-identity.ts` (new), `src/main/security/path-guard.ts`, `tests/unit/main/file-identity.test.ts`, `tests/unit/main/path-guard-identity.test.ts`, `tests/e2e/security/path-guard-identity.spec.ts`; read for context: `src/main/dialog/save-target.ts`, `dialog-ipc.ts`.
- Base..Head: no git; files from the caller and dev report. Probe: scratchpad `probe/probe.test.ts` (outside the repo).
- Full `lint` / `typecheck` / `test:unit` were not run because P03/P04 devs are editing `src/main/{project,settings,jobs,ffmpeg,cache,media}` right now. The scoped runs above are what I rely on.

## M2 probe, end to end through `checkSaveTarget` (real guard, `isInput: guard.isReadInput`)
Imported `clip.mp4` and an NFD-named `café.mp4`; made `hard.mp4` (hard link) and `sym.mp4` (symlink):
| Target | Result |
|---|---|
| `CLIP.MP4`, `Clip.Mp4` (APFS case variants) | refused, `is-input` |
| NFC `café.mp4` and NFD spelling | refused, `is-input` |
| `hard.mp4`, `sym.mp4` | refused, `is-input` |
| `clip2.mp4` (similar name), `fresh.mp4` | granted |
| `clip`, `CLIP` (extension appended) | `exists` (N-01 still first) |
| `out.mp4` write-granted only | granted; after `allowRead(out)` refused, `is-input` |
| `clip.mp4` deleted and recreated at the granted path | refused, `is-input` |
M2 is closed.

## Rulings
- **`statSync` instead of `lstat`: agree.** `fileIdentity` is a general helper; `out.mp4 -> source.mp4` must be the source. Guard callers pass canonical paths (no links left), so both calls agree there. A swap of the final component to a link after canonicalisation now resolves to the link's target, which is the more conservative answer for an overwrite guard.
- **`isReadInput` no longer excludes write-granted files: agree.** The only caller that needed the exclusion was project save-back; it now passes `() => false` (T-020 round 2), and the e2e `..._may_overwrite_the_project_that_was_opened` stays green. `dialog:saveExport` is the only other caller (`dialog-ipc.ts:73`). A plain write target is still not an input (probe above).
- **Identity at grant plus current identity of granted paths: agree.** It covers rename after grant, replace at the granted path, grant before create, and a hard link made after the grant (all unit-tested). `clearGrants` clears the identity set.
- **Granted but missing returns false: agree.** There is nothing to overwrite. The string match only counts when the target exists (`path-guard.ts:126-128`).

## Findings
**Medium**
- **M-1. A write grant taken before the file became an input stays valid (S-03 is a helper only so far).** `resolveAllowed(out, 'write')` still returns `out` after `allowRead(out)` (e2e asserts it on purpose). Until P08's `export:start` calls `isInputIdentity(output, jobInputs)` and repeats it before the `.part` rename, the guard itself does not stop that write. This is a tracking item, not a defect in T-021: P08 already carries it (`phase-08-security-requirements.md:20,65`, a test named by the audit). Do not mark S-03 closed on the strength of T-021 alone.

**Low**
- **L-1. Comment says "fail closed" for a fail-open result.** `file-identity.ts:10`: "null never matches (fail closed for callers)". For an overwrite guard a null identity makes `isInputIdentity` return false, which allows the write. In practice null means missing, dangling or unreadable, where there is nothing to overwrite, so the behaviour is right; only the wording is wrong (S2). Reword to "null never matches: a missing output has nothing to protect".
- **L-2. NFD/NFC tests depend on literal bytes.** `path-guard-identity.test.ts:42/44/161/162` and the e2e spec lines 57/60 use `'café.mp4'` in NFD vs NFC form (I checked the code points: `0x301` vs `0xe9`), so they do have teeth today, but any editor or formatter that normalises the file would silently make both strings equal and turn the tests into a string match. Use `'café.mp4'` and `'café.mp4'` escapes.
- **L-3. Recorded identities are never pruned until `clearGrants()`.** A deleted granted file's `dev:ino` stays in `readIdentities`; if the filesystem reuses that inode for an unrelated file, that file reads as an input (false positive, refusal only, so it fails safe). I tried 2000 create/delete cycles on this APFS volume and the inode was not reused, so this is theoretical here.
- **L-4. Exotic volumes.** On a filesystem that reports `ino = 0` or unstable inodes (some network or FAT-family mounts), identities may collide or never match. Not worth code for MVP; mention in P08/ops notes if external-drive support matters.
- **L-5. TOCTOU window remains** (check, then rename). The dev flags it and P08's second check before the rename shrinks it. Accepted.

## Performance
- `isReadInput` costs `canonicalPath` (an `lstat` per component) plus one `stat` of the target plus one `stat` per read-granted file, only at a save dialog. Measured with 1000 grants and a miss: 3.2 ms per call. Acceptable.
- `allowRead` adds one `stat` per grant (up to 1000 per drop batch); negligible.
- Hot path untouched: `resolveAllowed` is still string-based, 0.03 ms per call, no `stat` added.
- The read side is still string-based, so a case-variant path is denied (fail closed, usability only); the dev lists this as known and the audit accepted it.

## Tests have teeth?
- The case-insensitive and normalisation `it.skipIf` probes (`path-guard-identity.test.ts:19-28`) ran on this APFS volume: 62 passed, 0 skipped. On a case-sensitive CI volume they skip, which is correct because aliasing cannot exist there.
- Case, NFC/NFD, hard link, symlink, late hard link, rename, replace, create-after-grant, clearGrants and write-then-read ordering each map to a test. The dev's RED evidence (12 of 17 failed before the change; 4 of 5 e2e failed with the old `isReadInput`) is consistent with the tests I read; I did not rerun a negative control myself.
- Names follow `test_[system]_[situation]_[expected]`; unit files import `node:fs`, `vitest` and src only (no `electron`). File sizes are under the cap (path-guard.ts 150, largest test 182).

## Declined to judge
- How P08 should call `isInputIdentity` and where in the rename flow (P08 scope).
- Behaviour on non-APFS volumes (HFS+/network/exFAT): not testable here.

## Positive observations
- Identity key uses `bigint` stat so large APFS inodes cannot collide through float rounding.
- No case folding or Unicode normalisation anywhere; the filesystem decides what "same file" means.
- The helper is standalone and reusable by P08 (`isInputIdentity`).

## Recommended actions
1. Fix wording L-1 and the escapes in L-2 (both cosmetic, no behaviour change).
2. Keep S-03 open until P08 lands the `export:start` check and the pre-rename re-check (M-1).
3. PM: rebuild `out/` without test hooks and run `check:test-hooks` at the end.

## Questions for the user
1. Should importing a file that already has a write grant revoke (or downgrade) the write grant, instead of relying on P08 to re-check?
   Khuyến nghị: no; leave the grant and let P08 re-check at `export:start` and before the rename. A revoke would break Ctrl+S on a project that is both saved and reopened.
   Hệ quả nếu chọn sai: if we revoke, saving back to a reopened project fails with a permission error; if P08 forgets the check, an export can overwrite a file the project also reads.
   Độ tin cậy: cao (`path-guard.ts:90-94` and the e2e asserting the grant survives; P08 doc already lists the test).
2. Is a refusal for "export over a file I also imported" (the S-03 behaviour, `is-input`) acceptable UX for the MVP?
   Khuyến nghị: yes; the user exports to a new name, and the error message from P03/P08 should say so.
   Hệ quả nếu chọn sai: users who re-edit an exported file and re-export to the same name get a refusal they may not understand.
   Độ tin cậy: cao (matches the audit's S-03 and the dev's ruling).
