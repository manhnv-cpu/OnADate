## Verdict
- Critical issues: 0
- Risk: medium
- Secret scan: clean (pack scanner, 5 text files, 0 findings; build/icon.icns binary not opened)
- Typecheck: not run (.mjs, no typecheck script applies)
- Lint: not run (not in the allowed command set for this review; developer reports `npm run lint` rc 0, unverified by me)
- Build: not run (told not to run dist / gate:release; out/ lock held)
- Tests: 34/34 (`node --test verify-dist-icon.test.mjs verify-dist-wiring.test.mjs`: 10 icon + 24 wiring, rc 0). Full `test:scripts` 246/246 is the PM's number, not re-run by me.
- Handoffs: none
- Plan tasks: T-076 steps 1-5 delivered per the dev report; missing: Finder/Dock visual acceptance (owner), `docs/DEVELOPMENT_GUIDELINES.md:50` check list update

## Scope
- Files reviewed: build/icon.icns (use only), electron-builder.yml, scripts/release/verify-dist-checks.mjs (84 lines), verify-dist.mjs (70), verify-dist-wiring.test.mjs (136), verify-dist-icon.test.mjs (83)
- Base..Head: no git; change set = the files above as named by the caller. Repo-file sha256 before and after my scratch work are identical (checks `86d170e2...`, verify-dist.mjs `d61a39ac...`, icon test `27521d5a...`, icon.icns `1153d0fd...`).
- Context: reports/fullstack-developer-261209-t076-icon-c-build.md; the built app has `CFBundleIconFile = icon.icns` and Resources/icon.icns is 641906 B, same as build/icon.icns.

## Critical
none

## High
none

## Medium

**M1. Docs drift: the verify:dist check list lacks `app-icon`** (review-lessons V4)
- `docs/DEVELOPMENT_GUIDELINES.md:50`: "Checks: `codesign-verify`, ..., `info-plist`, `asar-layout`, ..." has no `app-icon`.
- Why: the doc is the operator's list of what `verify:dist` proves; a reader will think the icon is unchecked.
- Fix: insert `app-icon` after `info-plist` (docs-manager / dev, not me).

**M2. A symlinked icon in Resources is accepted (asymmetry with the rest of the file)** (S3, T5)
- `verify-dist-checks.mjs:78-80`: `existsSync(file)` ... `sha256(file)` follow symlinks. Probe in scratch: `Resources/icon.icns -> build/icon.icns`, real plist, reference = build/icon.icns gives `violations: []`.
- The same file states its convention for the sibling checks: line 23 "lstat; symlinks are neither listed nor followed". `checkAppIcon` breaks that convention and no test pins either choice.
- Why it matters: a packaged app whose icon is a link to an outside file passes verify:dist but loses its icon once copied/installed elsewhere (install-local-app copies the bundle). Low exploit value, real correctness gap.
- Fix: `lstatSync(file)`; require `isFile()` and not `isSymbolicLink()`, else a violation. Add a test (symlink to the reference fails; dangling symlink already fails via `existsSync` false, a directory named `icon.icns` throws EISDIR, which `verifyDist` turns into a violation, but a direct caller gets a throw).

## Low

**L1. Test name overclaims.** `verify-dist-icon.test.mjs:77` `test_buildIcon_repo_asset_is_an_icns_with_all_ten_iconset_sizes_and_wired_in_mac_config` asserts only the `icns` magic, header length == file size, and the yml line (:79-82). Ten sizes are not checked (the dev report shows them verified once by hand with iconutil/sips). Rename (drop `all_ten_iconset_sizes`) or parse the icns entries (types ic04..ic14 / ic07-ic10 chunk table) and assert them. (S2)

**L2. `JSON.parse(r.stdout)` unguarded in `checkAppIcon`.** `verify-dist-checks.mjs:72`. Non-JSON plutil output throws SyntaxError from a direct call (probe confirmed). In `verifyDist` the try/catch at `verify-dist.mjs:56` turns it into a violation and the wiring test `plutil_output_not_json` pins that, so fail-closed holds end to end; only the unit-level contract ("returns violations") is inconsistent. Optional: catch and return a violation.

**L3. Case-sensitive extension.** `verify-dist-checks.mjs:76` rejects `icon.ICNS` (probe: "is not an .icns file"). Fail-closed, acceptable (electron-builder writes lowercase); note only.

**L4. Fixture shape (T1).** The "bytes differ" fixture (`:48`, 15 B vs reference 20 B) differs in length, so size-only and prefix comparison mutants die by luck. A same-length one-byte-flip fixture would pin the full-content hash. Cheap to add.

**L5. Not pinned: absolute path, empty string, non-string `CFBundleIconFile`, upper-case ext (T5).** Code handles them (probe: `/etc/hosts` and `a/b` -> "plain file name", `..` -> "...icns missing", NUL byte -> "not an .icns"); only `../evil.icns` is tested. One table-driven test would pin them.

**L6. Arrange/Act/Assert not marked** in the icon tests; tests are 2-5 lines so it reads fine. They touch the real fs (temp dir, removed in `after`, `:13`), against "unit tests do not depend on external state"; acceptable because the unit under test is an fs check and the temp dir is self-cleaning. Names follow `test_[system]_[situation]_[result]`.

## Fail-closed walk (focus list)

| Case | Result | Evidence |
|---|---|---|
| plutil non-zero | violation `plutil exit N ...` | `:71`, test :62-70 (also checks `/usr/bin/plutil` absolute path and last arg) |
| plutil cannot start | `realRun` gives status 127 -> same path | `verify-dist.mjs:22-25` |
| non-JSON plutil output | throws; `verifyDist` catch -> violation | `verify-dist.mjs:56`, wiring test line 103 |
| missing / empty / non-string CFBundleIconFile | violation | `:73`, test :37 |
| `../x.icns`, `a/b`, `/abs` | violation "plain file name" | `:74`, probe; test :52 covers `../` only |
| `..` | harmless: resolves to `Resources/...icns`, missing | probe |
| non-.icns | violation | `:76`, test :58 |
| file missing / dangling symlink | violation | `:78`, tests :42, wiring :118 |
| reference missing | violation, not a pass | `:79`, test :71 |
| symlink to same bytes | PASSES (M2) | probe |
| hash mismatch | violation with both hashes | `:81`, test :47 |
| shell injection | none: `spawnSync(..., { shell: false })`, args array, `sysTool` absolute path; `checkAppIcon` spawns only plutil; no env var override of the reference (`io.iconReference` is an in-process seam, default `REFERENCE_ICON` from `import.meta.dirname`) | `verify-dist.mjs:23`, `:44` |
| file sizes | 84 / 70 / 136 / 83 lines, all < 200 | `wc -l` |

## Mutation controls (scratch copies only, under the scratchpad `mut/` dir; both icon and wiring suites run on each)

| Mutant in `checkAppIcon` | Killed by |
|---|---|
| m1 skip sha (`got === want` -> `true`) | `test_checkAppIcon_icon_bytes_differ_from_reference_fails_with_both_hashes` (33 pass / 1 fail) |
| m2 drop basename guard | `..._icon_name_escaping_resources_fails_without_reading_it` |
| m3 drop reference-exists check | `..._unreadable_reference_icon_fails_closed` |
| m4 ignore plutil status | `..._plutil_failure_fails_closed_and_tool_is_called_by_absolute_path` |
| m5 drop `.icns` extension check | `..._non_icns_extension_fails` |
| m6 drop file-missing check | `..._named_icon_file_missing_from_resources_fails` |
| m7 size-only compare | the bytes-differ test (message regex needs hex hashes; also lengths differ, see L4) |

Answer to the focus question: yes, the sha mutant is killed, and each guard has exactly one killer test. The one unmutated gap is symlink (M2).

## Tech debt
- `verify-dist.mjs:43` and `:44`: `info-plist` and `app-icon` each run plutil on the same Info.plist (2 spawns). Fine at this size; fold into one read if a third plist check arrives.
- `gate:release` does not run `verify:dist` (dev report says so); an icon-less dist would still pass the gate. Separate ticket if wanted.

## Declined to judge
- Icon artwork quality at 16/32 px (needs eyes in Finder/Dock; verify:dist proves bytes only). Owner/designer.
- Provenance and license of the icon source (`icon-c-final/AppIcon.iconset`): not in this change set; I did not open the binary.
- Whether `app-icon` should join `gate:release`: outside T-076 OWNED paths per the dev report.

## Positive observations
- Fail-closed on every branch that returns, uniform `{violations}` shape, sha256 over whole files, plain-file-name guard placed before any fs access.
- Wiring tests updated so plutil failure now fails both `info-plist` and `app-icon`; shared `iconReference` seam keeps tests off the real build/ dir.
- RED-first evidence in the dev report (SyntaxError on missing export, 22/25 wiring red) is credible.

## Recommended actions
1. Add `app-icon` to `docs/DEVELOPMENT_GUIDELINES.md:50` (M1).
2. Make `checkAppIcon` reject symlinks via `lstatSync` and add a test (M2).
3. Fix test name at `verify-dist-icon.test.mjs:77` or add the ten-size assertion (L1).
4. Optional: table-driven edge test (absolute path, empty, non-string), same-length flipped-byte fixture (L4, L5), guard `JSON.parse` (L2).

## Questions for the user
1. Should `checkAppIcon` reject a symlinked `Resources/icon.icns`?
   - Khuyến nghị: reject (lstat, regular file only), consistent with `walkRegularFiles`.
   - Hệ quả nếu chọn sai: a bundle with a link to an outside file passes verify:dist; icon may vanish after install/copy; failure is silent until a GUI look.
   - Độ tin cậy: trung bình (probe proves it passes today; real electron-builder output never links it, so impact is theoretical).
2. Keep the "ten sizes" claim in the asset test name?
   - Khuyến nghị: drop it from the name now, add icns chunk parsing only if the icon gets regenerated often.
   - Hệ quả nếu chọn sai: a future 5-size icns passes the test while the name says ten.
   - Độ tin cậy: cao (the test body at :77-83 shows what it asserts).
