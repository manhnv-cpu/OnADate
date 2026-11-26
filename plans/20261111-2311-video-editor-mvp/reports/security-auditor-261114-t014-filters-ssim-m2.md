## Summary
- Scope: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · working tree (not a git repo) · T-014 files (`scripts/ffmpeg/{configure-flags.txt,buildconf-rules.mjs,check-ffmpeg-buildconf.mjs}`), the built binary `vendor/ffmpeg/bin/ffmpeg` (9.0.2), `src/main/security/path-guard.ts`, `src/main/dialog/{save-target,dialog-ipc}.ts` (M2) · surface: upload (untrusted media), authz (path grants), PII (local user files) · env: Electron app, macOS 15 APFS (case-insensitive), no ffmpeg spawn site in `src/` yet (`rg spawn|execFile src/`: 0 hits)
- Verdict: MERGE_WITH_FOLLOWUP. No floor applies. Nothing is exploitable today because no app code spawns ffmpeg yet. Every ffmpeg finding is a condition on P04/P08/P13. M2 is real today but needs the user to confirm a macOS "Replace?" prompt.
- Findings: 0 Critical, 0 High, 3 Medium, 4 Low · scanner: 0 findings, 10 files (`$SCRATCH/audit/t014/scanner.md`) · gitleaks: not run (not installed) · npm audit: not run (no lockfile change)
- Top finding: S-01. Every option of every one of the 43 filters can load its value from a file with `/opt=<path>`, and ffmpeg echoes the file content to stderr. Removing `ssim` does not close this. The control that matters is how the graph is built.
- Rulings: Q1 yes, for named options (only `ssim:stats_file`/`f`), but see S-01 · Q2 keep `ssim` in the release binary, with the conditions in S-01 and C-1 · Q3 keep the fixture-only filters under the same conditions · Q4 M2 is Medium. Fix it by `dev:ino` identity, not by case-folding strings · Q5 S-05, S-06, S-07.
- Not assessed: size and memory DoS with real encoders (only `-f null` probed). mov `dref` external references (the reviewer handed this over; not probed in this round). The packaged app (no electron-builder config exists: `package.json` `build` = null).

`$SCRATCH` = `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/2dd55e4c-74bb-406c-a792-b2192f513b8b/scratchpad`. Probes are in `$SCRATCH/audit/t014/`: `help-all.txt` (`-h filter=` for all 43 filters), `probe-gate.mjs`, `m2/probe.mts` (copies of `path-guard.ts`, `save-target.ts` and `allowed-extensions.ts` with only the import paths rewritten). WS note: the brief's WS has no `.claude/`, so the scanner ran from `/Users/nguyenvanmanh/AI-Workspace/.claude/skills/security-scanner/`.

## Findings
### S-01 [Medium] Any filter option can read a file through `/opt=<path>`, and stderr echoes the content (owner: P08, P04)
- Boundary: graph text → ffmpeg graph parser → local files. Exfiltration goes through stderr, then the log or an error shown in the renderer.
- Scenario: a renderer-supplied string reaches the graph. For example, a future colour or transition field is passed through instead of a number: `lutyuv=/y=/Users/u/.ssh/id_ed25519`. The job fails, and ffmpeg's stderr contains the file's first bytes. If main logs stderr or returns it in an error, the content leaves the sandbox.
- Evidence: measured on the built binary with `-vf "lutyuv=/y=<file>"` and `-filter_complex "[0:v]hue=/s=<file>[o]"`. stderr printed `Error when parsing the expression 'SECRET_LINE_1 top secret` (the full first line). A valid expression in the file is used silently (`/y=expr.txt` containing `val*0.5`: exit 0). A missing file prints `Error loading value for option 'y' from file`. The `lavfi` input-device graph rejects `/c` (`Option not found`). The same parser handles `-/filter_complex <file>` content.
- Why it matters for the rulings: this read primitive exists in all 43 filters, `ssim` or not. `phase-08-export-pipeline-core.md:85` lists option names to avoid (`stats_file`, `file`, `psfile`...). That deny-list does not cover the `/` prefix.
- Remediation:
  1. The P08 `compile-export` test also asserts that every option name comes from a fixed per-filter map and matches `^[a-z][a-z0-9_]*$` (no leading `/`).
  2. Every value matches `^-?\d+(\.\d+)?$`, a fixed enum, or a stream label `^\[[a-z0-9_]+\]$`.
  3. Main never forwards raw ffmpeg stderr to the renderer. Logs keep exit code + a fixed-vocabulary classification (or the last N lines with paths and expression text redacted).
  4. Copy rules 1-3 into the P04 spawn rules (proxy, thumbs, waveform graphs).
- Verify with: `test_compileExport_option_name_with_slash_prefix_is_rejected` in the P08 compile test. Arrange: a graph AST with `{filter:'hue', opt:'/s', value:'1'}`. Act: compile. Assert: throws.
- Confidence: high on the mechanism. Reach is medium: it needs a string path into the graph, and none exists yet.

### S-02 [Medium] M2: the `is-input` guard is keyed on byte strings; case, Unicode normalisation and hard-link aliases of a source pass it (owner: T-021)
- Boundary: `dialog:saveExport` (renderer controls `suggestedName`) → `checkSaveTarget` → `allowWrite` on an imported source.
- Scenario: the user imports `/d/clip.mp4` (read grant). A compromised renderer, or the user's own typing, calls `dialog:saveExport` with `suggestedName: 'CLIP.MP4'`. The panel opens in the last-used folder. macOS asks "Replace?" and the user confirms. `isReadInput('/d/CLIP.MP4')` is false, so a write grant is issued. P08 then overwrites the source while it is reading it: the source is destroyed and the output corrupt.
- Evidence:
  - `path-guard.ts:109` and `:116` use `readFiles.has(target)` (string identity).
  - `canonicalPath` keeps the caller's case (`canonical(CLIP.MP4)` ends `/CLIP.MP4`).
  - `save-target.ts:30` relies on that string.
  - Probe on APFS (`m2/probe.mts`):
    - `isReadInput(CLIP.MP4)`, NFC `café.mp4` (NFD imported) and hard link `hard.mp4` are all `false`.
    - `checkSaveTarget` returns `ok:true` for `CLIP.MP4` and for NFC `café.mp4`.
    - `dev:ino` is equal for all three aliases.
  - The no-confirm path is closed: `checkSaveTarget('/d/CLIP','mp4')` → `exists` (lstat is case-insensitive).
- Read side: fails closed. `resolveAllowed('/d/CLIP.MP4','read')` is `null`, and a case variant of a read dir gives `relative()` = `../..`, so deny. That is a usability gap (a relinked path stored in other case is denied), not a bypass.
- Write side: no escalation. A write grant is still only issued by a dialog, and only for the file the user confirmed.
- Impact: loss of the user's original media (integrity). There is no confidentiality impact.
- Remediation (fix shape for T-021):
  1. `allowRead`: also record `${dev}:${ino}` from `statSync(target,{bigint:true})` in `readInputIds`.
  2. `isReadInput(p)`: string check OR (`lstatSync(canonical)` exists and its `dev:ino` is in `readInputIds`). ENOENT → false.
  3. Keep `canonicalPath` as the containment key.
  4. Do not case-fold strings: that is wrong on case-sensitive APFS and external volumes.
  5. `realpathSync.native` is an acceptable normaliser for existing paths (probe: it returns on-disk case `/clip.mp4` and NFD bytes `65cc81`). It misses hard links and needs the file to exist, so it is not the identity test.
- Verify with (`tests/unit/main/path-guard.test.ts`): `test_pathGuard_case_variant_of_read_input_is_input_true`, `test_pathGuard_nfc_variant_of_nfd_input_is_input_true`, `test_pathGuard_hardlink_of_read_input_is_input_true`. Arrange: allowRead `clip.mp4`. Act: `isReadInput('CLIP.MP4')`. Assert: true. Skip the case test when `fs` is case-sensitive (probe `existsSync(upper)`).
- Confidence: high.

### S-03 [Medium] The `is-input` check runs only at dialog time; a write grant issued earlier still targets a later input (owner: P08 `export:start`, T-021)
- Scenario:
  1. The user exports to `/d/out.mp4` (write grant).
  2. They import `/d/out.mp4` to re-edit (read grant added; `isReadInput` is false by design because it is also write-granted, `path-guard.ts:116`).
  3. "Export again" reuses the granted path without a new dialog. `resolveAllowed(out,'write')` succeeds (`path-guard.ts:107`).
  4. The source is overwritten while it is being read.
- Evidence: probe `write grant first, then import: isReadInput false`, `resolveAllowed(write) still granted true`. Grants never shrink before `clearGrants`.
- Remediation: in `export:start`, compute the `dev:ino` of every job input. Refuse when the output path exists with an equal `dev:ino`. Check again right before renaming `.part` over the target. This extends the N-01 rule already in `phase-08:87` from "path" to "identity, at job time".
- Verify with: `test_exportStart_output_identical_to_job_input_is_refused`. Arrange: write grant, then read grant on the same file. Act: `export:start`. Assert: `EXPORT_OUTPUT_EXISTS`, target untouched.
- Confidence: high on the guard behaviour. Medium on reach: the P08 UI flow ("export again" without a dialog) is not written yet.

### S-04 [Low] Expression DoS: `while(1,1)` hangs ffmpeg indefinitely (owner: P04, P08, P09)
- Evidence: 8 s alarm hit (rc 142) for `lutyuv=y='while(1,1)'`, `setpts='while(1,1)'` and `aevalsrc='while(1,1)'`. The libavutil evaluator has no file or exec function. The `enable=` timeline option of every `T` filter uses the same evaluator.
- Size probes returned an error, no blow-up: `pad=w=32000:h=32000` and `scale=16384:16384` → `-f null` encoder open error, exit 234 in 0 s. `adelay=delays=200000000S:all=1` → 6.8 MB RSS.
- Remediation: S-01 rules 1-2 make expressions unreachable. Every spawn (proxy, thumbs, waveform, export, golden tests) gets a wall-clock timeout + SIGTERM→SIGKILL. P08 already has this; P04 has "timeout + kill khi huỷ" only, so add a wall-clock timeout there.
- Confidence: high.

### S-05 [Low] A crafted `.mp4` that is an ffconcat script opens through the `concat` demuxer (allow-listed) and reads a file in a subfolder (owner: P04)
- Evidence: `configure-flags.txt:24` enables `concat`. `holiday.mp4` = `ffconcat version 1.0\nfile private/secret.mp4`, opened with no whitelist → `Input #0, concat` and the private file decoded. With `-format_whitelist mov,mp3,aac,wav` → `Format not on whitelist`, exit non-zero.
- `safe=1` (default) blocks absolute paths and `..`, so reach is the media file's own subtree.
- `phase-04:82` already requires the whitelist, so this is a test gap, not a design gap.
- Docs drift: `phase-04:82` says segment join `-format_whitelist concat`; `phase-08:86` (measured in T-014) says `concat,mov`.
- Remediation: P04 `ffprobe` and every `ffmpeg` input carry `-format_whitelist mov,mp3,aac,wav`. Never pass `-safe 0` on user media. Fix the phase-04 text to `concat,mov`.
- Verify with: `test_mediaImport_ffconcat_script_named_mp4_is_rejected`.
- Confidence: high.

### S-06 [Low] The gate's filter parser skips lines it does not recognise, so an extra filter can pass (owner: T-014 follow-up)
- Evidence: `buildconf-rules.mjs:33` regex `^\s*[T.][S.]\s+(\S+)\s+\S+->\S+`. `probe-gate.mjs` appends a `drawtext` line to the real `-filters` output:
  - `" T. drawtext"` → exit 1.
  - `" TSC drawtext"` (FFmpeg ≤ 6 had 3 flag columns) → exit 0.
  - `" C. drawtext"` → exit 0.
- Mitigated: `EXPECTED_VERSION` = 9.0.2 (`:2`) fails first on any version bump. Same class as the reviewer's L1 for protocols.
- Remediation: parse every line after the `------` separator. A non-empty line that does not match is a violation (`unparseable filter line`). Add a test with a 3-column line.
- Confidence: high.

### S-07 [Low] The gate checks `vendor/ffmpeg`, not the binary that ships (owner: P13)
- Evidence: the gate runs only in `ffmpeg-build.yml:44` and `package.json:24` (`ffmpeg:check-license`). `dist` (`package.json:27`) does not run it, and no packaging config exists yet. `ffmpeg -filters` reports the filters of the `libavfilter.dylib` it loads via `@rpath`, so a wrong dylib copied into `Resources/lib` would not be caught.
- Remediation: P13 `verify:dist` runs `check-ffmpeg-buildconf.mjs <App>.app/Contents/Resources/bin/ffmpeg` and `check-macho-bundle.mjs` on the bundled tree, with `DYLD_*` unset.
- Confidence: medium (P13 not written).

## Rulings on the five questions
1. **Named options of the 43 filters.** I read `-h filter=<name>` for all 43. The only file option is `ssim` `stats_file`/`f` (writes). No `file`/`filename`/`psfile`/`model`/`script`/`url`/`hint` elsewhere.
   - String/expression options: adelay, amix weights, asetpts, pan args, volume, aevalsrc, sine samples_per_frame, crop, format, fps, hue, lutyuv, overlay x/y, pad, rotate (angle, out_w/h, fillcolor), scale, setpts, setsar, settb, xfade expr.
   - None reaches files; the risk is DoS only (S-04). Forced filters (crop, rotate, transpose, hflip, vflip, trim, atrim, format, aformat, null, anull) have no file option.
   - Caveat: S-01 (`/opt=` on every option).
2. **`ssim` stays in the release binary.**
   - To set any option, an attacker must get bytes into the graph text. Main writes that text into `mkdtemp` (0600) from ajv-validated typed IPC fields. The only other writer would be a same-uid local process, which is outside the model.
   - Removing `ssim` removes one write primitive, but the read primitive (S-01) stays in every filter. The control is the same either way: typed graph construction, enforced by the compile test.
   - `stats_file` content is fixed-format (`n:1 Y:... All:...`), so a misuse overwrites a file but cannot plant code.
   - One binary means golden tests measure the shipped decoder and encoder.
   - Conditions: C-1 below + S-01 rules 1-3. Revisit the split at P13 only if C-1 cannot be enforced.
3. **Fixture-only filters (`aevalsrc`, `sine`, `testsrc2`, `pan`, `settb`).** Same ruling: keep.
   - They have no file option.
   - `aevalsrc`/`settb` expressions are DoS only.
   - Source filters are reachable only from a graph the app writes.
   - Condition C-1 applies to them too.
4. **M2.** Medium (S-02), plus the ordering gap (S-03).
   - Read grants fail closed under case aliases, so there is no read bypass.
   - Fix shape: `dev:ino` identity for `isReadInput` and at `export:start`.
   - Not string case-folding. `realpath.native` only as a normaliser.
5. **Fail-open in the T-014 gate.** S-06 (parser) and S-07 (shipped-binary coverage).
   - Otherwise fail-closed, confirmed: an empty list → violation (`buildconf-rules.mjs:52`), an extra filter → violation, buildconf flags = allow-list (`:45-48`).

**C-1 (condition for Q2/Q3).** Mark the test-only block in `configure-flags.txt` (lines 81-88) with a machine-readable tag, e.g. `# @test-only` on each line, or a `# @test-only-begin/end` pair. The P08 `compile-export` test then reads the flags file and asserts that no compiled app graph contains a test-only filter (`ssim aevalsrc sine testsrc2 pan`; `settb` stays app-usable if P12 needs it). This keeps one source of truth (`phase-08:85`).

## Threat model
| Boundary | Threats considered | Controls found (path:line) | Gaps |
|---|---|---|---|
| Graph text → libavfilter | named file options, `/opt=` file load, expression DoS, test-only filters in app graphs | filter allow-list `configure-flags.txt:37-90`; gate `buildconf-rules.mjs:70-72`; typed-graph rule `phase-08:85`, `phase-12:64` | S-01, S-04, C-1 |
| Untrusted media → demuxer | content-probed alternative demuxer (concat, image2), HLS | demuxer allow-list `configure-flags.txt:23-24`; runtime whitelist `phase-04:82`, `phase-08:86` | S-05 (test), mov dref not assessed |
| Save panel → write grant | overwrite a source via an alias, unconfirmed extension append | `save-target.ts:27,30`; `dialog-ipc.ts:36-43` | S-02, S-03 |
| Build → shipped binary | gate drift, parser format change | gate on `vendor/` (`ffmpeg-build.yml:44`) | S-06, S-07 |

## Checked, no finding
- 43 filters present = 39 `--enable-filter=` + 4 `buffer*`; `metadata/ametadata/curves/arnndn/psnr/vmafmotion/movie` absent (`-filters`, 51 lines).
- `ssim=stats_file=-` → `Error opening output files` (no stdout write path).
- `lavfi` indev graph rejects `/opt=` (`Option not found`). lavfi is not content-probed, and `-format_whitelist` excludes it.
- The read side of the path guard fails closed for case variants of files and directories (`path-guard.ts:106-111`).
- The extension-append path refuses an existing case variant (`save-target.ts:27`, probe `exists`).
- Scanner: 0 findings on 10 files.

## Next steps
1. fullstack-developer (T-021): S-02, plus the identity helper reused by S-03.
2. fullstack-developer (P08): S-01 rules 1-3, S-03, C-1. P04: S-01 rule 4, S-04 timeout, S-05 test + phase-04 text fix.
3. fullstack-developer (T-014 follow-up): S-06. devops-engineer (P13): S-07.
4. tester: add the named tests above.
5. code-reviewer: re-review T-021. M2 can close once the three alias tests pass.

## Unresolved questions
1. Should T-021 also fix S-03 (identity re-check at `export:start`), or leave it to P08?
   - Khuyến nghị: T-021 ships the `dev:ino` helper and the `isReadInput` fix; P08 calls the helper at job start and before rename. `export:start` does not exist yet.
   - Hệ quả nếu chọn sai: if P08 forgets, a re-export to a previously granted path that is now an input destroys the source with no prompt at all.
   - Độ tin cậy: high.
2. Implement C-1 with a tag in `configure-flags.txt`, or move the test-only filters into a separate release build now?
   - Khuyến nghị: tag + compile-test assertion (single binary). Revisit a split build at P13 only if the compile test cannot see every graph (e.g. a P04 proxy graph built elsewhere).
   - Hệ quả nếu chọn sai: a split now doubles CI build time (~95 s locally, 10-20 min on CI), and golden tests stop measuring the shipped binary. Skipping C-1 entirely lets `ssim` with `stats_file` slip into an app graph unnoticed.
   - Độ tin cậy: medium.
3. May main log ffmpeg stderr at all (S-01 rule 3)?
   - Khuyến nghị: log the exit code, a classified reason and at most the last 20 lines, with absolute paths and quoted expression text redacted. Never send raw stderr to the renderer.
   - Hệ quả nếu chọn sai: raw stderr in logs turns any future graph-injection bug into file disclosure through shared bug reports. Logging nothing makes field debugging of export failures blind.
   - Độ tin cậy: medium.

# Re-audit 1 (T-021, 2026-11-14)

## Summary
- Scope:
  - `src/main/security/file-identity.ts` (34 lines)
  - `src/main/security/path-guard.ts:65,82-88,117-132,136`
  - consumers `src/main/dialog/save-target.ts:25-33` and `dialog-ipc.ts:36-44,63-73`
  - dev report `fullstack-developer-261114-t021-path-guard-identity.md`
- Verdict: S-02 **fixed**. S-03: the helper is **adequate**; the condition stays on P08 (wiring `export:start` + the check before rename). Two new Low findings, no Medium or above. MERGE_WITH_FOLLOWUP is unchanged.
- Runs:
  - `npx vitest run` on `file-identity`, `path-guard-identity` and `path-guard`: 3 files, 44/44 pass. On APFS the case and NFC tests ran: the `skipIf` probe was false here.
  - Probes: `$SCRATCH/audit/t014/m2b/probe.mts` (APFS) and `probe-vol.mts` (APFS, plus FAT and exFAT images mounted under `m2b/` and detached afterwards). Both run on copies of the T-021 files with only the import paths rewritten.

## Probe results (current code)
| Case | `isReadInput` | `checkSaveTarget(...,'mp4',isReadInput)` |
|---|---|---|
| `CLIP.MP4` vs imported `clip.mp4` | true | `is-input` |
| NFC `café.mp4` vs NFD import | true | `is-input` |
| hard link `hard.mp4` | true | `is-input` |
| symlink `link.mp4 -> clip.mp4` made after the grant | true | `is-input` |
| unrelated `other.mp4` / new `new.mp4` | false | `ok` / `ok` |
| write grant `out.mp4`, then import `out.mp4` (also `OUT.MP4`) | true / true | n/a |
| write-only `out.mp4` | false | n/a |
| granted file renamed after the grant / replaced at the granted path / granted before it existed (queried as `LATER.MP4`) | true / true / true | n/a |
| FAT and exFAT images: `CLIP` / NFC / other | true / true / false | `is-input` / `is-input` / `ok` |

More measurements:
- `isInputIdentity`:
  - `CLIP` vs `[clip]` → true; `hard` vs `[nfc, clip]` → true; a missing output → false.
  - A symlink output → true, because `statSync` follows links.
- Inode stability: ino is stable across a rename on APFS, FAT and exFAT. No ino was reused in 50 create/delete cycles on any of the three. exFAT reports negative ino values (`16777253:-1`), but they are still unique per file.

## Rulings
**(a) Path-based `isInputIdentity` at `export:start` and again before the rename is adequate. fstat on an fd adds nothing here.**
- The inputs are opened by the ffmpeg child, so main has no fd for them to fstat.
- `rename()` replaces a directory *name*, not an fd. Measured:
  - A rename over a hard-link alias replaces only that name. `clip.mp4` kept `SOURCE`; `hard.mp4` became `EXPORT2`, so the source survives under its other name.
  - A rename over a case alias replaces the source's own entry: `src.mp4` became `EXPORT3`. An already open fd still read `SRC2`.
  - So the export finishes, and the source is lost afterwards. The name-based check right before the rename is the control that matters.
- The window left between that check and the rename needs a same-uid local process, which is outside the model.
- When the user did not choose overwrite, P08 should use the `exclusive` path of `writeFileAtomic`. `atomic-write.ts:67` does `link(tmp,path)` and fails with EEXIST, so that case has no window at all.

**(b) Accepted.** A file that is both write- and read-granted counts as an input. That is exactly S-03.
- Re-exporting over a re-imported output is refused with `EXPORT_OUTPUT_EXISTS`/`is-input` (`dialog-ipc.ts:42-43`).
- Project save-back is unaffected: `dialog-ipc.ts:67` passes `() => false`.
- A hard link `x.beto.json` to a media file would get a project write grant. But `writeFileAtomic` replaces the name by rename (`atomic-write.ts:68`), so the media inode is not touched. No finding.

**(c) New bypasses**
- Symlink swap after the grant: closed. `resolveAllowed(write)` re-canonicalises, so a link at the granted name resolves elsewhere and gets `null` (`path-guard.ts:109-112`). `isInputIdentity` follows the link, so it is true. A rename replaces the link itself.
- Inode reuse after a delete: it can only make a fresh file look like an input. That fails closed (refusal). It was not observed on APFS/FAT/exFAT. `isReadInput` also recomputes the live identity of each granted path (`:130`), so a stale `readIdentities` entry never lets anything through.
- Unmount/remount (new `dev`): the recorded ids go stale, but the live loop over `readFiles` (`:130`) still matches aliases. Fail-closed behaviour is kept.
- Network volumes: see R-02.

## New findings
### R-01 [Low] The dialog-time check sees only exact file grants; inputs reached through a folder grant are not inputs (owner: P08)
- Evidence: `path-guard.ts:128-130` iterates `readFiles`/`readIdentities` only. Media resolved through `readDirs` (relink folder, `allowReadDirectory`) or `appReadDirs` is not covered. The dev lists this as a known gap.
- Scenario: a clip relinked from a picked folder is a job input. `dialog:saveExport` to that file (after "Replace?") passes `isReadInput`.
- Fix: in P08, `export:start` is the authoritative check. It must call `isInputIdentity(output, inputs)` where `inputs` comes from the same args builder that spawns ffmpeg: media, PNG rasters, the concat list, the graph file. Do not use a hand-kept list. Repeat the check before the rename.
- Verify with: `test_exportStart_output_equal_to_relinked_input_is_refused`.

### R-02 [Low] Network volumes are not measured; if `ino` is per-name there, aliases fall back to string compare (owner: P08)
- Not measured: SMB, NFS, WebDAV (no server here). If a client synthesises `ino` per name, `CLIP.MP4` and `clip.mp4` get different ids. That fails open exactly as before T-021: no regression, but no gain either.
- Fix (cheap, P08): in `export:start`, also refuse when `realpathSync.native(output) === realpathSync.native(input)` for any input. Earlier probe: `realpath.native` returns on-disk case and NFD bytes. Keep `dev:ino` as the primary key, because only `dev:ino` catches hard links.
- Confidence: medium (network volumes not measured).

## Status
| ID | Status |
|---|---|
| S-02 | fixed (probes above, unit 44/44) |
| S-03 | helper fixed; the P08 call sites remain a condition (+R-01, R-02) |

## Re-audit 1 questions
1. Should P08 use `writeFileAtomic(..., {exclusive:true})` (link + unlink) for exports where the user did not choose overwrite?
   - Khuyến nghị: yes. It makes "do not replace" atomic and needs no identity race analysis. Use rename + the identity check only when overwrite was confirmed.
   - Hệ quả nếu chọn sai: rename-only leaves a microsecond window where a file appearing at the target is silently replaced. Exclusive-only breaks the "Replace?" flow the user confirmed.
   - Độ tin cậy: high.
2. Add the `realpath.native` comparison (R-02) now in P08, or wait for a user on a network volume?
   - Khuyến nghị: add it now. It is one call per input at job start, and it covers volumes where `ino` is unreliable.
   - Hệ quả nếu chọn sai: if skipped, a user exporting on an SMB share under a different case can overwrite the source after "Replace?". If added, there is a negligible stat cost.
   - Độ tin cậy: medium.
