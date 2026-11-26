## Verdict
- Critical issues: 0
- Risk: high
- Secret scan: clean (pack scanner, 17 files, 0 findings; LGPL-2.1.txt excluded as licence text)
- Typecheck: not run (no TypeScript in scope; .mjs/.sh only, type-safety scanner n/a)
- Lint: not run (no lint config for scripts/**, eslint belongs to P01; npm scripts forbidden by caller)
- Build: not run (caller forbade rebuild). Evidence on the existing build: `check-ffmpeg-buildconf.mjs vendor/ffmpeg/bin/ffmpeg` exit 0 `{"violations":[],"missing":[]}`; `ffmpeg -version` = 9.0.2; otool shows `@rpath/libavcodec.63.dylib`, `LC_RPATH @executable_path/../lib`
- Tests: 33/33 (`node --test 'scripts/**/*.test.mjs'`, exit 0, 0 fail, 0 skipped)
- Handoffs: none
- Plan tasks: 7/8, missing: `gpg --verify` of the .asc (phase step 1, owner decision still open); also unverified: `--long` 60 min fixture, workflow never run on a runner

## Scope
- Files reviewed: `scripts/ffmpeg/{build-ffmpeg-lgpl.sh,build-ffmpeg-lgpl.test.mjs,check-ffmpeg-buildconf.mjs,check-ffmpeg-buildconf.test.mjs,configure-flags.txt,ffmpeg-9.0.2.sha256}`, `scripts/fixtures/{generate-fixtures,fixture-specs,fixture-builders,fixture-ffmpeg,fixture-verify,frame-code}.mjs` + 3 test files, `licenses/ffmpeg/{SOURCE.md,LGPL-2.1.txt}`, `.github/workflows/ffmpeg-build.yml`
- Base..Head: no git range (repo is not under git, files untracked). Whole files reviewed. Read-only probes against `vendor/ffmpeg/**` and `tests/fixtures/media/generated/**`; scratch work in the session scratchpad only (mutation copies, probe scripts).
- All files < 200 lines (max 157), kebab-case. No TODO/FIXME in scope.

## Critical
None. I found no input that makes a real GPL/nonfree FFmpeg pass the gate (see "Gate analysis").

## High

### H1. The binary path of the licence gate has no test; 2 of 6 mutations of it stay green (T2, T5)
`scripts/ffmpeg/check-ffmpeg-buildconf.mjs:73-80`
```js
function collectFromBinary(binary) {
  return { version: runFfmpeg(binary, ['-version']), buildconf: runFfmpeg(binary, ['-buildconf']), ...
```
Every test feeds `--from-stdin`; the only binary test is a nonexistent path. CI runs the binary path (`ffmpeg-build.yml:49`). Mutation controls on a scratch copy, 10 tests each:
- `buildconf: ''` in `collectFromBinary` -> pass 10, fail 0 (gate no longer reads `-buildconf`; a GPL build with only `--enable-gpl` and no external lib then passes).
- `buildconf: runFfmpeg(binary, ['-version'])` -> pass 10, fail 0.
- Control: dropping `--enable-gpl` from the list, ignoring `missing[]`, skipping the version check, or exit 2 -> 0 are all caught (fail 1-2).
Fix: add tests that run the checker against a stub executable (a tiny shell script in a tmpdir that prints canned text per `-version/-buildconf/-encoders/-filters`): (a) clean -> 0, (b) `-buildconf` prints `--enable-gpl` -> 1, (c) stub exits non-zero -> 2, (d) `-buildconf` prints nothing -> 1 (needs M1 fix below). Re-run mutations 1-2, they must go red.

## Medium

### M1. Gate fails open on empty/absent `buildconf` and has no positive licence assertion
`check-ffmpeg-buildconf.mjs:41,49-51`: `buildconf = ''` default, then `includes()` over nothing. Repro (JSON from the real build with the field changed): `buildconf: ""` -> exit 0; field deleted -> exit 0. A parser/format change in FFmpeg output silently disables the licence check (the encoder list is the only remaining guard).
Fix, strongest first: (1) require `buildconf` to contain `--enable-shared` and `--disable-static` (also fixes M2b); (2) also run `ffmpeg -L` and require "GNU Lesser General Public" + "version 2.1" (this is the licence compiled in by configure: nonfree/GPL/version3 each print different text; verified on the real binary: prints LGPL "either version 2.1"); (3) better still, compare the `-buildconf` flags (minus `--prefix`) to `configure-flags.txt`: any unexpected `--enable-*` fails. That makes the gate an allow-list instead of a 5-string deny-list.

### M2. Two real policy holes pass the gate (exit 0, verified with `--from-stdin`)
a. `--enable-version3` -> exit 0. Configure turns that into "LGPL version 3 or later" (configure:4839-4845), but `SOURCE.md` and the shipped `LGPL-2.1.txt` state 2.1. Either add `--enable-version3` to FORBIDDEN_FLAGS (R-002 intent) or make the licence text conditional. `-L` check in M1 catches it.
b. A static build (`--enable-static --disable-shared`) -> exit 0. The dynamic-link obligation is only enforced in the workflow's otool step, not by `npm run ffmpeg:check-license` / P13's re-run of the checker on the bundle (phase "Next Steps"). Fix with M1(1).

### M3. Interrupted download wedges the build script
`build-ffmpeg-lgpl.sh:33` `curl ... -o "$TARBALL"` writes straight to the final path; if curl dies mid-transfer, `set -e` exits leaving a partial file. Next run: file exists -> skip download -> sha mismatch -> `downloaded=0` so the file is not removed -> same failure forever until manual `rm`. Repro (run twice, exit 1 both times, 1000-byte file still there): partial file at `<out>/.cache/ffmpeg-9.0.2.tar.xz`. Fix: `curl -o "$TARBALL.part"`, verify sha on `.part`, then `mv`; on mismatch of a cached (non-user) file inside `$OUT/.cache` delete it.

### M4. `--out` is unguarded `rm -rf`, and a failed build destroys the previous good one
`build-ffmpeg-lgpl.sh:50` `rm -rf "$WORK" "$OUT/bin" "$OUT/lib" "$OUT/include" "$OUT/share" "$OUT/licenses"`. `--out /usr/local` (or `~`) deletes real directories. Not run (would start a full build). Also: the delete happens before configure, so a failed rebuild leaves `vendor/ffmpeg` with no `bin/`, and `ffmpeg-configure.txt` (line 57) is written before the build and stays after a failure (records a configure line for a build that does not exist); `.work` is not removed on failure (no EXIT trap; only an ERR trap that prints the log tail).
Fix: build into `$OUT.new` (or `$WORK/stage`) and swap on success; refuse `--out` that is not empty or lacks a marker file the script wrote (`.beto-ffmpeg-out`); write `ffmpeg-configure.txt` after success; `trap 'rm -rf "$WORK"' EXIT`.

### M5. "Reproducible" claim: no `--disable-autodetect`; CI does not check external dylib deps
`configure-flags.txt` has no `--disable-autodetect`. Autodetected today (build.log:35-38): appkit, avfoundation, coreimage, bzlib, iconv, zlib, securetransport. On this machine all deps are `/usr/lib`, `/System`, `@rpath` (I re-checked every dylib + both executables: zero other paths). Brew is not installed here, so this is only proven for a clean machine; a dev or runner with Homebrew `libxcb` etc. in pkg-config can link a non-system dylib and break the relocatable bundle, and the workflow's otool step (`ffmpeg-build.yml:45-47`) only greps `@rpath/libavcodec` on `bin/ffmpeg`. Fix: add `--disable-autodetect` + explicit `--enable-zlib --enable-bzlib --enable-iconv --enable-appkit --enable-avfoundation --enable-coreimage` (or keep autodetect and add a CI step: every `otool -L` entry of bin/* and lib/*.dylib matches `^(/usr/lib/|/System/|@rpath/)`). Also record clang/SDK version in `ffmpeg-configure.txt`; `LC_BUILD_VERSION minos 15.0 / sdk 15.5` means the binary needs macOS 15, but ADR-001 targets macOS 13+. Set `MACOSX_DEPLOYMENT_TARGET=13.0` (dev lists this as unverified; I measured minos 15.0, so it is a defect, not just unverified). The build is source-pinned, not bit-identical (`--prefix` absolute path is embedded in `-buildconf` output); SOURCE.md should not imply more.

### M6. `pumpFrames` swallows a `make()` error and never ends stdin -> hang
`scripts/fixtures/fixture-ffmpeg.mjs:28-34`: `catch { /* child died */ }` also catches a throw from `make(n)` (e.g. `encodeFrameCodeRgb` RangeError for n > 65535). stdin is never ended, ffmpeg waits forever, `run()` never settles. Repro (stub `cat` as child, make throws at n=3): "HUNG: run() never settled after 4s". Latent today (max 3600 frames) but a CI hang until the 60 min timeout. Fix: in the catch, `stdin.destroy(err)` (or `child.kill()`), and reject `run()` with the error; add a test with `cat`/`node -e` as the child. Same file has no tests at all (`fixture-ffmpeg.mjs`, `fixture-verify.mjs`, `generate-fixtures.mjs`), and `run()` has no timeout.

### M7. Fixture self-check does not verify the beep audio (AC-024 / AC-037 depend on it)
`fixture-verify.mjs:76-84` `checkFlashFrames` checks flash frames only; for beepflash the audio gets `if (!hasAudio) throw`. A beepflash whose audio is continuous or silent would be marked `verified: true`. I measured the current file with silencedetect: beeps correct (silence_start 0.1075 / 10.112 / 20.117, ends 10.005 / 20.011), so the output is right today; the check is missing. Same for `music-7min.m4a` / `audio-only-30s.m4a` (only duration + stream type). Fix: add a `volumedetect`/`silencedetect` check (beep at 0-0.1 s, silence 0.2-9.9 s) to `checkFlashFrames`.
Negative controls I ran against the existing files (all red as wanted): CFR file claimed VFR; 60 fps file claimed 30 fps; beepflash read as coded video; wrong duration; good file claimed corrupt; music file claimed `sine-` (RMS -21.8 vs -23). The video self-checks have teeth.

### M8. Determinism is proven for one machine only; manifest hides the host
Dev measured 2 identical runs on one M2. The sha256 values in `manifest.json` come from VideoToolbox hardware encoders (Ruling 4, "not measured on another machine"). I re-hashed all 11 files: 0 mismatches against the manifest, so the manifest is faithful. But the manifest keys are `schema, generator, ffmpeg, long, files`: no macOS version / chip, and a failed run leaves the previous `manifest.json` (still `verified: true`) next to half-written files (`generate-fixtures.mjs:58-71`, manifest written only at the end, never deleted at start). Fix: delete `manifest.json` at start; add `host: {os, arch, chip}`; document that consumers (P04/P08) must rely on `params` and self-checked properties, not on `sha256`, across machines.

### M9. Workflow actions pinned by tag, not commit SHA
`ffmpeg-build.yml:22,24,31,57,61,68`: `actions/checkout@v4`, `setup-node@v4`, `cache@v4`, `cache/restore@v4`. For a closed-source product with a hard licence gate, pin to full SHAs (Dependabot can bump). Positive: top-level `permissions: contents: read`, no secrets, no `pull_request_target`, no `restore-keys` (no stale-cache fallback), the gate step runs on cache hit too.

## Low
- `check-ffmpeg-buildconf.mjs:41` `echo null | node ... --from-stdin` -> uncaught TypeError stack trace, exit 1 (fail closed, but not the documented `{violations,missing}`/exit 2). Validate with `typeof input === 'object' && input !== null`, and each field `typeof === 'string'`.
- `check-ffmpeg-buildconf.mjs:13` substring match gives false positives on `--disable-libx264` (fails closed; harmless, note only).
- `ffmpeg-build.yml:36` cache key `hashFiles('scripts/ffmpeg/**')` includes `*.test.mjs` and the checker: editing a test throws away a 2-3 minute build (dev measured 2m20s). Hash only `build-ffmpeg-lgpl.sh configure-flags.txt ffmpeg-9.0.2.sha256`; add `runner.os`/`runner.arch`.
- `ffmpeg-build.yml:45-47` otool only on `bin/ffmpeg`, only `libavcodec`; extend to ffprobe and every dylib install name `@rpath/` (SOURCE.md claims all).
- `licenses/ffmpeg/SOURCE.md`: no explicit written-offer sentence (what is offered, for how long, how to ask). Owner-pending URL is accepted, but add the wording together with the URL. "Người dùng có thể thay các .dylib" is only true for a notarized app if the user can re-sign or the app carries `com.apple.security.cs.disable-library-validation`; note it for P13. SOURCE.md is Vietnamese-only; decide if the user-facing notice needs English.
- `licenses/ffmpeg/` lacks FFmpeg's `LICENSE.md` (build copies it to `vendor/ffmpeg/licenses/`, which is git-ignored): the committed record is incomplete if P13 packs from the repo.
- `gpg --verify` not done: sha256 pin is trust-on-first-use from the same host (two downloads agree). Accepted by dev as open Q2; keep it as a release blocker.
- Plan/phase text still says `node --test scripts/ffmpeg/` (steps 2, 6, success criteria). Ruling 1 is right (Node 24 treats a directory argument as a module); `project-manager` should fix the plan text.
- `fixture-builders.test.mjs`: tests assert substrings of the ffmpeg argv, i.e. shape guards (T2). The behaviour is covered only by the generator self-check, which CI does not run (`fixtures` job off). Acceptable while the job is disabled; list it as a known gap.
- `generate-fixtures.mjs:49` does not run the licence checker on the ffmpeg it uses; `BETO_FFMPEG_DIR` pointing at a GPL build works silently (fixtures are test data, so low).
- `build-ffmpeg-lgpl.sh:46` `tr -d '[:space:]'` silently joins a flag that contains a space; no flag does today.

## Gate analysis (focus 1)
- Real-binary bypass attempts: none found. Reason, verified in the 9.0.2 `configure` of the pinned tarball: every GPL external lib (frei0r, libcdio, libdavs2, libdvdnav, libdvdread, librubberband, libvidstab, libx264, libx265, libxavs, libxavs2, libxvid, avisynth; configure:2029-2043) needs `--enable-gpl` (`die_license_disabled`, 4830), every nonfree lib needs `--enable-nonfree` (4833). So the two flag strings cover those libs. `--enable_gpl` (underscore) is rejected by configure (`die_unknown`, 4770-4780), so spelling tricks do not build. `--enable-libfdk-aac` and `--enable-libfdk_aac` both hit `libfdk` (probed, exit 1). Uppercase or split flags (`--ENABLE-GPL`, `--enable- gpl`) pass the checker but cannot come out of a real configure.
- `--from-stdin` probes that PASS but should not (crafted JSON, exit 0): `--enable-version3`; `--enable-libxvid` / `--enable-libvidstab` without `--enable-gpl` (impossible in a real build, shows the list is a deny-list); static build; empty or missing `buildconf`; libxvid in the encoder list (`FORBIDDEN_ENCODERS` knows only 3 names).
- Probes that fail closed (exit 1/2): wrong version, `9.0.2` without the `ffmpeg version` prefix, missing encoder/filter, non-number `buildconf` (crash, exit 1), unreadable binary (exit 2), no args (exit 2).
- LGPL obligations: dynamic link met (otool on ffmpeg, ffprobe, all dylibs); licence text shipped (`licenses/ffmpeg/LGPL-2.1.txt` is byte-identical to the tarball's `COPYING.LGPLv2.1`); configure line recorded (`ffmpeg-configure.txt`, `-buildconf`); source offer: URL pending owner (accepted), wording see Low. `eq` correctly not required; real build has `lutyuv`, `hue`, no `eq`.

## Rulings judged (dev report)
1. Glob instead of directory args: agree (see Low, plan text).
2. `--extra-ldflags` for rpath (dylibs also get `LC_RPATH`): agree, harmless. Verified lib has the rpath.
3. `--from-stdin` JSON of four fields: agree.
4. VideoToolbox with fixed bitrate + bitexact: agree with the caveat in M8.
5. Keep `include/ share/ .cache/` in `vendor/ffmpeg`: agree (git-ignored; 35 MB); P13 must pack only `{bin,lib,licenses}`.
Follow-up 1: disabled `fixtures` job is correct. `ruby -ryaml` parse: jobs `build, fixtures`, `fixtures.if == false`, `permissions {"contents"=>"read"}`. No test reads `vendor/` or `generated/` (rg confirmed), so no env guard is needed. Closed Q3 (VFR jitter +-13 ms): measured VFR is real (hevc `r_frame_rate 90000/1`, `avg 5400000/179963`; beepflash vfr `101250000/3375011`), accept.

## Tech debt
- `scripts/ffmpeg/check-ffmpeg-buildconf.mjs`: deny-list -> allow-list against `configure-flags.txt` (M1(3)).
- `scripts/fixtures/fixture-ffmpeg.mjs`, `fixture-verify.mjs`, `generate-fixtures.mjs`: zero unit tests; add stub-child tests.
- `scripts/ffmpeg/build-ffmpeg-lgpl.sh`: staging dir + atomic swap (M4).

## Declined to judge
- App-side LGPL notice (About box, third-party notices screen): belongs to P13.
- Notarization / library-validation entitlement for user-replaceable dylibs: P13 and ADR-001 condition 5.
- Whether LGPLv3 (`--enable-version3`) is acceptable to the owner: policy call, I flagged only the mismatch with the shipped text.
- Fixture quality of `music-7min.m4a` / `audio-only-30s.m4a` content: no AC cited in scope beyond existence and duration.
- Real behaviour of `macos-15` runner (VideoToolbox, Homebrew contents): not measurable here.

## Positive observations
- sha256 verified before `tar` extraction; curl `--proto =https --tlsv1.2`; all expansions quoted; flags in a bash array; no `eval`; `set -euo pipefail`; no shell in any spawn (`execFileSync`/`spawn` with arrays); backpressure handled with a listener-leak-free `drained`.
- Generator self-checks actually go red on wrong files (7 negative controls); regression tests for the two real bugs found (VFR rounding, -3 dB upmix).
- Single source of truth for flags; workflow least-privilege, fixtures job cleanly separated.

## Recommended actions
1. H1: stub-binary tests for the checker, rerun mutations M1/M2.
2. M1 + M2: fail closed on empty/absent buildconf; require `--enable-shared`; add `ffmpeg -L` LGPL-2.1 assertion; decide on `--enable-version3`.
3. M5: `MACOSX_DEPLOYMENT_TARGET=13.0` (binary currently needs macOS 15) and `--disable-autodetect` or a CI dependency allow-list.
4. M3 + M4: `.part` download, staging dir, guarded `--out`.
5. M6 + M7 + M8: fix `pumpFrames`, verify beep audio, manifest host + delete-at-start.
6. M9 and Low items; add the written-offer wording when the owner gives the URL; do the `gpg --verify` before release.

## Questions for the user
1. `--enable-version3` (LGPLv3) acceptable or forbidden?
   - Khuyến nghị: forbid (add to the gate); SOURCE.md and licence text say LGPL-2.1.
   - Hệ quả nếu chọn sai: allowing it ships LGPLv3 obligations under a 2.1 notice; forbidding it only costs a flag nobody uses now.
   - Độ tin cậy: cao (configure:4839-4845 maps version3 to "LGPL version 3 or later").
2. Raise the macOS deployment target to 13.0 now (rebuild needed, about 2.5 min)?
   - Khuyến nghị: yes, before P13 packs the binary.
   - Hệ quả nếu chọn sai: bundled ffmpeg refuses to start on macOS 13/14, which ADR-001 lists as supported.
   - Độ tin cậy: cao (`otool -l`: `minos 15.0`, `sdk 15.5`).

---

# Re-review 1 (2026-11-14): Fix round 1 + Fix round 2

## Verdict (updated)
- Critical issues: 0
- Risk: medium
- Secret scan: clean (no new secrets; scanner not re-run, diffs are scripts/tests/YAML; rg for tokens in changed files: none)
- Typecheck: not run (no TS in scope)
- Lint: not run (no lint config for scripts/**)
- Build: not run (rebuild forbidden). Fresh build from the dev (vendor/ffmpeg bin 23:51): gate exit 0 `{"violations":[],"missing":[]}`; `check-macho-bundle.mjs vendor/ffmpeg` exit 0 `{"checked":9,"violations":[]}`; `otool`: minos 13.0
- Tests: 89/89 (`node --test 'scripts/**/*.test.mjs'`, 0 fail, 0 skipped; I ran it)
- Handoffs: none (see Declined: mov external references, for security-auditor)
- Plan tasks: 7/8, missing: `gpg --verify` of the .asc (owner action, unchanged)

## Status of the original findings
| Id | Status | Evidence |
|---|---|---|
| H1 binary path untested | FIXED | New `check-ffmpeg-binary-path.test.mjs` (stub executable). Re-ran my 2 mutations: `buildconf: ''` -> 27 pass / 5 fail; `-version` instead of `-buildconf` -> 41 / 2. Extra mutations (wrong list for licence, demuxers, protocols, filters in `collectFromBinary`) all red (1 fail each). |
| M1 fail-open on empty buildconf, no positive licence check | FIXED | empty buildconf -> exit 1; field missing / null / array / number / bad JSON -> exit 2 with message; `-L` text must contain "GNU Lesser General Public" + "version 2.1" (v3 text, GPL text, empty -> exit 1); flags are an allow-list from `configure-flags.txt`. |
| M2 version3 / static pass | FIXED | `--enable-version3` -> exit 1 (substring + allow-list); `--enable-static` and missing `--enable-shared` -> exit 1 (tests exist). |
| M3 partial download wedge | FIXED | `.part` + sha check + `mv`; a corrupt cached tarball in `<out>/.cache` is deleted on mismatch (repro: run -> exit 1, `.cache` empty); a user-supplied `BETO_FFMPEG_TARBALL` is never deleted. Stub-curl test covers exit 18 and wrong bytes. |
| M4 unguarded rm -rf, no staging | FIXED | marker/empty-dir guard (repro: foreign non-empty dir -> exit 2, untouched), `DESTDIR` staging, swap only on success, `EXIT` trap removes `.work`, `ffmpeg-configure.txt` written after success and now records clang + SDK. Test "failed run keeps previous good build" present. |
| M5 minos / autodetect / CI deps | FIXED | `MACOSX_DEPLOYMENT_TARGET=13.0` + `-mmacosx-version-min=13.0`; I measured `minos 13.0` on lib and exe; `--disable-autodetect --enable-zlib`; new `check-macho-bundle.mjs` (minos, deps only /usr/lib /System @rpath, exe LC_RPATH) wired into the workflow. |
| M6 pumpFrames hang | FIXED | `make()` throw now rejects and kills the child (my repro: "rejected boom", was "HUNG"); `run()` has a timeout (default 30 min; fixture encodes 2 s per media second, 10 min floor); 6 stub-child tests incl. backpressure and timeout. |
| M7 beep audio unchecked | FIXED | `fixture-audio-check.mjs` (silencedetect pattern) called from `verifyFixture`. Real files pass (30 s and 5 min VFR); negative controls throw: continuous sine claimed beepflash, wav claimed beep, 30 s file checked as 20 s. |
| M8 manifest provenance / stale manifest | FIXED | manifest `schema: 2` has `host` (macOS 15.7.4, arm64, Apple M2), `encoders`, `notes`; deleted at start (test with missing ffmpeg dir). Manifest on disk shows 11/11 `verified`. |
| M9 action SHA pins | FIXED | 6 `uses:` pinned to 40-char SHAs; I checked each against `git ls-remote https://github.com/actions/<repo>`: checkout 11d5960a = v4.4.0, setup-node 49933ea5 = v4.4.0, cache 0057852b = v4.3.0. Workflow still `permissions: contents: read`, `fixtures.if == false`. |
| Low: `null` stdin crash | FIXED | exit 2 + message. |
| Low: otool only libavcodec | FIXED | covered by macho check (ffmpeg, ffprobe, 7 dylibs). |
| Low: cache key includes test files / no runner | NOT FIXED | dev asked the owner (phase text fixes the key). Still a Low. |
| Low: SOURCE.md written-offer wording, re-sign note for dylib replacement, no `LICENSE.md` in `licenses/ffmpeg/`, `gpg --verify` | NOT FIXED | dev lists them as open. SOURCE.md configure line equals `configure-flags.txt` (checked by script). |
| Low: plan text `node --test scripts/ffmpeg/` | NOT FIXED | `project-manager` item. |

## Bypass probes on the new allow-list gate (crafted JSON from the real binary's output)
- Exit 1 (blocked): extra `--enable-libxvid`; extra harmless `--disable-asm`; `--enable-version3`; `--enable-version3` hidden inside `--extra-cflags='... --enable-version3'`; `-DCONFIG_GPL=1` in extra-cflags; duplicate `--prefix`; removed `--disable-autodetect`; removed `--disable-network`; demuxer typo `movv`; extra demuxer matroska / avfoundation; extra protocol http; empty demuxer or protocol list; GPL/v3/empty licence text; `lut3d`, `movie`, `sendcmd` listed; version `9.0.2-gpl`.
- Exit 0 (accepted, judged harmless): reordered flags (actual demuxer/protocol/filter lists are still checked, so a wrong order that changes the build is caught by those lists); flag with trailing space / leading tab / CR (normalised by trim); a duplicate of an allowed flag.
- Exit 0 and wrong, see L1, L2 below.

## New findings

### Medium
**N1. S-05 is only partly closed: more filters read or write files named in an option.** `buildconf-rules.mjs:6` `FORBIDDEN_FILTERS` is a deny-list of 7 names; the dev says other filters were not audited. Present in the fresh build (`-filters`): `curves` (`psfile` reads a file, `plot` writes one), `arnndn` (`model`/`m` reads a file), `fieldhint` (`hint` file), `ssim`, `psnr`, `vmafmotion` (`stats_file` writes), `metadata`, `ametadata` (`file=` writes). Reproduced in the scratchpad with the shipped binary:
`ffmpeg -f lavfi -i color=c=red:s=64x64:d=0.1 -vf "metadata=mode=print:file=<path>" -f null -` created the file; `ssim=stats_file=<path>` wrote 168 bytes. So a filter option string that reaches ffmpeg can overwrite an arbitrary file. `ssim` is REQUIRED (P00/AC checks), so it cannot be denied; the real mitigation is that the app builds filtergraph strings from typed values only.
Fix: use the same pattern as demuxers: `--disable-filters` + `--enable-filter=<allow-list>` (the 20 REQUIRED_FILTERS plus what P07/P08/P12 graphs actually use, plus `nullsrc/color/sine/aevalsrc/testsrc2/aformat/anull/null/setpts/asetpts/pan/...` that the fixture generator uses), and make the gate compare `-filters` to that list. Record the app-side rule in the security notes: no user text in filter option values. `security-auditor` should rule on `ssim:stats_file`.

### Low
- **L1.** `buildconf-rules.mjs:~44` `protocolNames` regex `^\s{2}(\S+)\s*$` needs exactly 2 spaces of indent: a protocol line with 3 spaces (`   concat`) is ignored, exit 0 (probe). The real format has 2, so no bypass today, but if FFmpeg changes the indent the check silently becomes vacuous except for `missing[]` (which still fails closed because `file`/`pipe` would be missing). Use `^\s+(\S+)\s*$` and keep the "Input:/Output:" headers (they have no indent).
- **L2.** `check-macho-bundle.mjs`: a bundle with executables but no dylib passes (`bin/ffmpeg` alone, empty `lib/`: `{"checked":1,"violations":[]}`, exit 0); the "no Mach-O files" guard survives mutation (`files.length === 0` -> `false`: tests 43/0), so it has no test. Add: require at least one `lib/*.dylib` and a test for an empty bundle (exit 1) and for exe-only (exit 1). Fail-closed behaviour otherwise confirmed: missing dir -> 2, `OTOOL=false` -> 2, `OTOOL=true` (prints nothing) -> 1 (minos missing + rpath missing), usage -> 2.
- **L3.** Marker guard refuses a fresh `--out` that only holds a pre-seeded `.cache/` (repro: exit 2 "refusing --out"). Documented path `BETO_FFMPEG_TARBALL` still works; allow `.cache` alone or document it.
- **L4.** `license` marker check is a substring test: a v3 text that also mentions "version 2.1" would pass (contrived; the real `-L` text for v3 does not). Fine to leave.

## Test teeth of the new tests
- Gate: 20 mutations on `check-ffmpeg-buildconf.mjs`, `buildconf-rules.mjs`, `check-macho-bundle.mjs` -> 17 killed. The 3 survivors: `--enable-version3` removed from FORBIDDEN_FLAGS (equivalent mutant: the allow-list reports it), "empty list guard" (equivalent: `missing[]` also fails), macho empty-bundle guard (real gap, L2).
- Fixture helpers are covered with stub children (`node -e`), not ffmpeg: good (unit tests do not depend on `vendor/`). `fixture-audio-check` tests are pure-logic; the real-file behaviour I verified by hand above.
- `build-ffmpeg-lgpl.test.mjs` last test is a shape guard (`MACOSX_DEPLOYMENT_TARGET`, `trap EXIT`, `DESTDIR`); the behaviours (guard, keep-previous-build, interrupted download) have real tests. Acceptable.

## Declined to judge
- The `mov` demuxer can follow external data references (`dref`) to other local files; ffmpeg limits this by default but it is the largest remaining file-read surface in the allow-list. `security-auditor` to confirm against S-05.
- Regenerating fixtures with the new build was done by the dev (manifest 00:00, files 23:56, ffmpeg 23:51; 11/11 verified); I did not regenerate.
- macOS 13 runtime run of the new binary: no machine here; only `minos 13.0` was measured.

## Recommended actions
1. N1: move filters to an allow-list (or have `security-auditor` accept the app-side rule) before P07/P08 build graphs.
2. L2: require at least one dylib in the macho check and add the two tests.
3. Low leftovers: cache key, SOURCE.md written-offer + re-sign note + `LICENSE.md`, `gpg --verify` before release, plan text.

## Questions for the user
1. Keep filters as a deny-list, or allow-list them like demuxers?
   - Khuyến nghị: allow-list (same mechanism, one more `--enable-filter=` line and one more list in the gate).
   - Hệ quả nếu chọn sai: any future filter FFmpeg adds, or any of the 9 present now (`curves`, `arnndn`, `metadata`, `ssim` stats_file ...), can read or overwrite a file if user text ever reaches a filter option.
   - Độ tin cậy: cao (reproduced a file write with the shipped binary).

---

# Re-review 2 (2026-11-14): T-014 filter allow-list (finding N1)

## Verdict (updated)
- Critical issues: 0
- Risk: low
- Secret scan: clean (changes are flags, rules, tests, YAML label, Markdown; no secrets)
- Typecheck: not run (no TS in scope)
- Lint: not run (no lint config for scripts/**)
- Build: not run (rebuild forbidden). Evidence on the rebuilt `vendor/ffmpeg`: `check-ffmpeg-buildconf.mjs vendor/ffmpeg/bin/ffmpeg` exit 0 `{"violations":[],"missing":[]}`; `check-macho-bundle.mjs vendor/ffmpeg` exit 0 `{"checked":9,"violations":[]}`; `ffmpeg -filters` lists 43 filters
- Tests: 101/101 (`node --test 'scripts/**/*.test.mjs'`, exit 0, 0 fail, 0 skipped; I ran it)
- Handoffs: security-auditor already separately ruling on `ssim` / fixture-only filters (not duplicated here)
- Plan tasks: 7/8, missing: `gpg --verify` of the .asc (owner action, unchanged)

## N1: FIXED
- Shipped binary: `metadata=...:file=`, `curves=plot=`, `arnndn=m=` now give `No such filter`; no file is created. `ssim=stats_file=` still writes a file (confirmed): that is the open item with the security-auditor and the app-side rule (typed values only).
- Gate: `-filters` must equal the `--enable-filter=` names plus `buffer abuffer buffersink abuffersink` (`ALWAYS_ON_FILTERS`). Flags file and buildconf agree (`--disable-filters`, 43 names, `--disable-filter=` guard of 14). SOURCE.md configure line equals the flags file (checked by script).
- Workflow: only the step label changed; 6 `uses:` still SHA-pinned, `permissions: contents: read`, `fixtures.if == false`.

## Probes on the filter allow-list (crafted JSON from the rebuilt binary's own output)
Exit 1 (blocked): extra `drawtext`, `signature`, `nullsrc` (source `|->V`), `nullsink` (`V->|`), `ssim360`, `volumedetec`, `ssim_`, `abuffer2`, `buffersink2`, a decoy description line (`.. aeval A->A curves V->V` reports `aeval`); `curves` / `metadata` get both the explicit file-I/O message and the allow-list message; tab-separated line; CRLF line; line without leading space; an allowed filter removed (`missing:["filter:xfade"]`); `buffer` removed; empty `-filters`; legend only; stderr noise only; every line in a 3-char flag format (all lines drift: "no filters listed" + all missing); `--enable-filter=curves` added to buildconf; `--enable-filter=settb` removed; `--disable-filter=` guard shortened.
Exit 0 (accepted): an allowed filter listed twice (Set, harmless); `--disable-filters` swapped with an enable line (a real build then lacks filters, which `missing[]` catches).
Exit 0 and wrong, see L1 below: an extra filter on a line that does not match the strict line regex.
- Substring/alias: names are compared as exact Set members, so `ssim360`, `volumedetec`, `ssim_` do not pass because `ssim` / `volumedetect` are allowed. FFmpeg's `-filters` has no alias lines.
- ALWAYS_ON abuse: the set is a constant in `buildconf-rules.mjs`, unioned into the policy. It cannot be extended from the flags file or from the ffmpeg output; a fake `buffersink2` is rejected; removing any of the four is `missing`. One residual: if a future FFmpeg makes them configurable, they would show as extra (fails closed).

## Mutants (my own, 11 on rules/binary path, ffmpeg tests only)
Killed: filter allow-list call removed (6 fail); `ALWAYS_ON` dropped from policy (7); `--enable-filter=` parsing disabled (7); `missing[]` loop off (4); `abuffersink` dropped (7); binary reads `-encoders` for filters (1); `FORBIDDEN_FILTERS` loop off (1, the explicit-message test); drop `metadata`/`ametadata` from `FORBIDDEN_FILTERS` (1, the guard test).
Survived: `--enable-version3` removed from `FORBIDDEN_FLAGS` (equivalent, allow-list reports it); and 2 loosened versions of the filter-line regex (name optional, second flag optional): 62/0. That is the real gap, L1.

## concat correction in phase-08: CONFIRMED
Ran on the rebuilt binary with a fixture list file:
- `-protocol_whitelist file -format_whitelist concat,mov -f concat -safe 0 -i list.txt -c copy` -> output written (1.42 MB, 20.02 s).
- `-format_whitelist concat` only -> `Format not on whitelist 'concat'` raised from the inner mov open, no output (exit 234).
- Default `-safe 1` rejects absolute paths (`Unsafe file name`), so `-safe 0` in phase-08 is needed; the list file must be written only by the app (a list entry can point at any file with `-safe 0`).
The phase-08 sentence is correct.

## New findings
### Low
- **L1. Filter line regex drift fails open per line.** `buildconf-rules.mjs:33` `/^\s*[T.][S.]\s+(\S+)\s+\S+->\S+/`: a line in another layout is silently ignored. Probes, all exit 0: `TSC curves V->V x`, `T.C drawtext V->V x`, `T drawtext V->V x` (1 flag), `TSdrawtext V->V x`, `.. drawtext Draw text` (no I/O column). Whole-output drift fails closed (probe above), and FFmpeg prints every line with one printf so a mixed layout is unlikely, but one unparsed line can hide a filter. Fix: after the `------` separator, count non-empty lines and require every one to parse (else violation "unparsed filter line"); same for demuxers/protocols (L1 of the earlier round). Add a test with one drifted line (the loosened-regex mutants stay green today).
- **L2. The allow-list is self-referential.** `configure-flags.txt` is both the policy and the build input, and the tests derive `ALLOWED_FILTERS` from it. Adding `--enable-filter=geq` (or any new filter) to the flags file passes the gate and every test; only `FORBIDDEN_FILTERS` (14 names) and the "has the needed ones" test guard it. Fix: pin the approved set in a test (exact `deepEqual` of the 43 names), so adding a filter forces a visible test edit and a review.
- Earlier Low items still open: cache key includes test files; SOURCE.md written-offer wording + re-sign note + `LICENSE.md`; `gpg --verify`; protocol regex indent; macho exe-only bundle; marker guard with pre-seeded `.cache`.

## Declined to judge
- Whether `ssim` (stats_file write) and the fixture-only filters (`aevalsrc sine testsrc2 pan settb`) ship in the release binary: security-auditor is ruling.
- Whether `rotate` (forced by `ffmpeg_select`) is acceptable: I confirmed it is in the forced list in the dev report and has no file option; no independent check of `./configure` this round.

## Recommended actions
1. L1: reject unparsed lines after the separator in `-filters`, `-demuxers`, `-protocols`; add one drifted-line test.
2. L2: pin the exact 43-name set in a test.
3. Remaining Low items from earlier rounds; `gpg --verify` before release.

No questions for the user.

---

# Re-review 3 (2026-11-14): Follow-up 2 (L1 listing parser, L2 pinned filter names)

## Verdict (updated)
- Critical issues: 0
- Risk: low
- Secret scan: clean (only rules/tests changed)
- Typecheck: not run (no TS in scope)
- Lint: not run (no lint config for scripts/**)
- Build: not run (rebuild forbidden). Real binary: `check-ffmpeg-buildconf.mjs vendor/ffmpeg/bin/ffmpeg` exit 0 `{"violations":[],"missing":[]}` (its real output parses under the strict rows); `check-macho-bundle.mjs vendor/ffmpeg` exit 0 `{"checked":9,"violations":[]}`
- Tests: 107/107 (`node --test 'scripts/**/*.test.mjs'`, exit 0, 0 fail, 0 skipped; I ran it)
- Handoffs: security-auditor (ssim / fixture-only filters, already in progress)
- Plan tasks: 7/8, missing: `gpg --verify` of the .asc (owner action)

## L1: FIXED
`buildconf-rules.mjs` `parseListing()`: header must end with a `---` line, then every non-empty row must match the exact 9.0.2 layout or the gate reports `unparsed <filter|demuxer|protocol> line (layout drift?)`. Probes on crafted JSON from the real output (all exit 1 unless stated):
- Filters: 3-char flags (`TSC curves`, `T.C drawtext`), 1-char flag, glued `TSdrawtext`, no I/O column, empty input side `->V`, missing name, tab-separated, second separator followed by an extra row, no separator, 2-dash separator, empty. Standard-format extras (`drawtext`, trailing spaces, CRLF) report `not in the allow-list`.
- Demuxers: ` D matroska` (1 space), ` DE matroska`, tab-separated, no leading space, no separator, empty; standard extras (matroska, avfoundation) report `not in the allow-list`.
- Protocols: 3-space row, 1-space row, tab-indented, trailing-space row `"  file "`, unknown header `Outputs:`, empty; standard extra `http` and `http:` report `not in the allow-list`.
- Baseline (real listing) exit 0.
- Informational, exit 0: a standard-layout row placed BEFORE the separator (inside the header) is not parsed. Real ffmpeg cannot print that, and a binary that lies would defeat the gate anyway; checking the header against the fixed legend text would close it. Not worth a finding.

Mutants on the new parser (own, ffmpeg tests only): my two former survivors recreated on `FILTER_ROW` (second flag optional; I/O column optional) -> now killed (1 fail each); demuxer flags loose (10 fail), protocol indent loose (1), unparsed line ignored (3), missing separator ignored (1), rows trimmed before match (13), demuxer alias not split (8) all killed. One survivor: widening the first flag class `[T.]` to `[TS.]` (68/0), harmless (row is still parsed and its name still checked against the allow-list).

## L2: FIXED
`test_filterPolicy_exact_43_filter_names_pinned_adding_one_needs_a_reviewed_test_edit` compares the sorted literal list with the policy. Mutation: appending `--enable-filter=geq` to a copy of the flags file -> 66 pass / 2 fail (the pin test and the `extra filter` test); the real flags file has no `geq`.

## Open (all Low, unchanged)
Cache key includes test files; SOURCE.md written-offer wording + re-sign note + `LICENSE.md`; `gpg --verify` before release; macho check passes an exe-only bundle; marker guard refuses a pre-seeded `.cache`; `-encoders` parsing still lenient (covered by the buildconf allow-list and forbidden-encoder names).

No questions for the user.
