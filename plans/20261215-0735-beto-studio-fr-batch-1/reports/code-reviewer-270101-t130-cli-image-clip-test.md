## Verdict
- Critical issues: 0
- Risk: low
- Secret scan: clean
- Typecheck: pass (`npm run typecheck`, exit 0, no output)
- Lint: pass (`npx eslint tests/integration/cli/cli-image-clip-render.test.ts`, no output)
- Build: pass (`npm run build` under `with-out-lock`)
- Tests: 2/2 (new file only, `vitest run --project integration`, 2.61 s; full integration suite not re-run, dev report says 274 passed / 1 skipped)
- Handoffs: none
- Plan tasks: 1/1 (T-130), missing: none

## Scope
- Files reviewed: tests/integration/cli/cli-image-clip-render.test.ts (new, 104 lines); dev report fullstack-developer-270101-t130-cli-image-clip-test.md. Neighbours read: cli-launcher.test.ts, clip-source-chain.ts, ffmpeg-spawn-policy.ts:93-97, media-harness.ts.
- Base..Head: 0605508..b508c37 (worktree-agent-acb6c760f7f25fa78)
- Not done: my own mutation run (read-only seat, shared out/). I checked the decoy premise directly with the vendored ffmpeg (below) and relied on the dev's mutation table for the rest.

## Critical
none

## High
none

## Medium
none

## Low
1. `tests/integration/cli/cli-image-clip-render.test.ts:103` `}, 180_000);` vs `:36` `timeout: 90_000`. Each case can run up to 3 CLI spawns (import, validate, render) at 90 s each, so the worst case is 270 s and the vitest timeout fires first. Only matters on a hung CLI; the failure message would then be a vitest timeout and not the spawn's `status: null`. Fix: pass the per-spawn timeout down, or raise the test timeout to about 300_000.
2. `:24` `if (!existsSync(ENTRY)) throw ...` checks existence only, so a stale `out/` gives a green run against old code (dev question 2). Same as `cli-launcher.test.ts:27`, PM accepted. Not a finding against this diff; noted only so the AC "test fails if the flag is dropped" is read as "after a fresh build".
3. `:37` and `:74` `as Record<string, unknown>` / `as ProjectV1` on `JSON.parse` (review item 5). The second is followed by `schemaVersion` and `assets` assertions and a CLI `validate`, so the shape is checked at runtime. Same pattern as `cli-launcher.test.ts:42`. Accept.
4. `:42` one 330-character line for the ffmpeg args. Lint passes; readability only.

## Tech debt
- `:78-81` the clip is injected by editing the project JSON (no `add-clip` CLI). If the project shape changes, `validate` in the same test will flag it. Revisit if a CLI clip command is added. PM already accepted.

## Declined to judge
- Windows/Linux, alpha PNG, EXIF rotation, image + video mixes, audio track: outside the T-130 AC (the dev report lists these as uncovered).
- A mutation that makes `cli-import` reject images by extension: not tried by the dev and not in the AC. The `assets[0].kind === 'image'` assertion at `:76` would catch it.

## Checks on the questions asked
- **Can it pass falsely?** Hard to. Three independent things must all be true for green: the mp4 is h264 1920x1080 with duration about 2 s (`:95-96`), and the centre pixel at 1 s is red (`:97-100`), which excludes a blank or black frame, a decoy frame (blue) and a non-picture. I ran the decoy premise by hand with the vendored ffmpeg: with `img-a%03d.jpg` (red) + `img-a001.jpg` (blue) and no `-pattern_type none`, the first frame decodes as `0 0 254` (blue). So the `%03d` case goes red on a dropped flag even if the spawn-policy guard (`ffmpeg-spawn-policy.ts:97`) were removed. Dev mutations: (a) flag dropped -> 2 red via the policy, (a2) policy off -> only the `%03d` case red, (b) image kind broken -> 2 red. I did not reproduce these; they are consistent with the source and my ffmpeg check (T2 satisfied by evidence, not by re-run).
- **Rest of T1 (shape blindness):** the fixture deliberately includes the unusual shape (printf name + numbered sibling). The plain-name case catches image-kind breakage; only one picture per project, as the report says.
- **Cleanup:** `afterAll` removes `dir` (mkdtemp under `os.tmpdir()`, realpath'd) including its own `tmp/` used as the CLI's `TMPDIR`. The test asserts no `beto-cli-*` left in that TMPDIR (`:102`). After my run no `beto-cli-image-clip-it-*` remained in `$TMPDIR`. The test starts no long-lived process; `spawnSync` with a timeout matches the existing launcher tests, and an orphaned Electron after a timeout is the same residual risk as there.
- **Flakiness:** deterministic inputs (solid colours, `-update 1`), run time about 1.3 s per case, thresholds wide (`r>180`, `g,b<70`, duration within 0.05 s). No ports, no network, no shared state between cases (separate `proj-<label>` folders; `staged.jpg` is reused but cases run in sequence). One more ffmpeg-version dependency: the decoy behaviour is image2 auto-detect, but ffmpeg is the pinned vendored build.
- **Test standards:** names `test_cliImageClip_<label>_import_validate_render_writes_an_mp4_showing_the_picture` (system, situation, expected) with Arrange / Act 1-3 / Assert comments. `it.each` name interpolation prints in full on vitest 5.1.0 (verbose output shows both names untruncated), so review-lessons T6 does not bite. Integration test cleans up after itself. 104 lines, under the 200 cap (V2).
- **Consistency with `cli-launcher.test.ts`:** same launcher spawn, own TMPDIR, `beto-cli-` leftover check, build-missing error text, `afterAll` rmSync. Differences are improvements: `ELECTRON_RUN_AS_NODE` stripped from the child env, `realpathSync` on the macOS tmp path. It does not support `BETO_CLI_TEST_LAUNCHER`; not needed here.
- **Type safety:** scanner 2 LOW, both the `JSON.parse ... as` casts above. Secret/OWASP scan: 0 findings. review-lessons T3: this directory is already run by `test:integration` (same as the other CLI tests); CI config not re-opened.

## Positive observations
- The decoy sibling is a real insight: without it, dropping the flag was invisible (the dev's first mutation run stayed green), and the comment at `:61-62` says why.
- Asserts the decoded pixel and not only ffprobe metadata.
- No binary fixtures committed; pictures generated at test time.

## Recommended actions
1. Optional: align the test timeout with three 90 s spawns (Low 1).
2. Merge as is.

## Questions for the user
none
