## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/.claude/worktrees/agent-acb6c760f7f25fa78/plans/20261215-0735-beto-studio-fr-batch-1/reports/fullstack-developer-270101-t130-cli-image-clip-test.md
- Task: T-130 · base 0605508 · Status: completed

## Đã thay đổi
- New `tests/integration/cli/cli-image-clip-render.test.ts` (104 lines), the only file changed (`git diff --stat` empty, one new untracked file; src/ untouched).
- Spawns the real launcher (`scripts/cli/beto-cli.mjs` -> Electron on `out/main/cli.js`) with its own TMPDIR. `it.each` over two picture names: `img-a%03d.jpg` and `img-plain.jpg`.
- Flow per case: make a red 640x480 JPEG at test time with vendor ffmpeg (nothing binary committed) -> `import --aspect 16:9` (asset `kind: 'image'`, schemaVersion 3) -> add a 2 s video-track clip to the JSON (the CLI has no add-clip command) -> `validate` (exit 0, `ok: true`) -> `render --preset 1080p --quality 0`.
- Asserts: render exit 0, `{type:'done', outputPath}`, file exists, ffprobe h264 1920x1080, duration ~2.0 s, centre pixel of frame at 1 s is red (proves the picture, not a blank frame), no `beto-cli-*` leftover in TMPDIR. Cleans its folder in afterAll.
- The `%03d` case also writes a blue decoy sibling `img-a001.jpg`. Reason (Ruling): FFmpeg image2 only reads a `%03d` name as a sequence when a numbered sibling exists; with none it falls back to the literal file, so without the decoy dropping the flag is invisible (first mutation run showed this: guard off + flag dropped still passed).

## Đã kiểm chứng (all run in this worktree, 2027-01-01)
- Baseline green: new test 2 passed, exit 0, 2.65 s total (`vitest --reporter=verbose`: `%03d` case 1253 ms, plain case 1305 ms).
- Mutation checks, sources restored from byte copies after each, `out/` rebuilt from clean source at the end, all inside one `with-out-lock` hold (script `scratchpad/mutations.sh`):
  - (a) drop `'-pattern_type','none'` in `src/shared/export-compiler/clip-source-chain.ts`, spawn policy on: RED, 2 failed, `{"type":"error","code":"INTERNAL"}`, exit 1 (the spawn policy in `ffmpeg-spawn-policy.ts:97` refuses the input).
  - (a2) same plus spawn-policy check disabled (`if (false)`): RED only for the `%03d` case (`expected 0 to be greater than 180`: ffmpeg read the blue decoy), plain case still passes. This shows the test catches the flag itself, not only the guard.
  - (b) `video-clip-chain.ts:74` image kind treated as video (`'imagex'`): RED, 2 failed, `FFMPEG_EXIT_NONZERO reason format-not-whitelisted`.
  - Clean source after restore: GREEN (baseline run and the final full run).
- `git diff --stat`: empty (src/ unchanged); `git status --short`: only the new test file (+ this report).
- `npm run typecheck`: exit 0. `npx eslint tests/integration/cli/cli-image-clip-render.test.ts`: exit 0. Type-safety scan: 2 LOW (`as` on `JSON.parse`, same pattern as existing tests), no CRITICAL/HIGH.
- Whole integration project: `with-out-lock -- sh -c "npm run build && npm run test:integration"`: exit 0, 47 files passed, 274 passed, 1 skipped (av-sync, `BETO_LONG=1`), 206 s (225 s with build). Includes the new file.
- `npm run fixtures:gen` ran first: exit 0, 21 files. (The test itself generates its own pictures and does not use them.)
- No leftover `beto-cli-image-clip-it-*` in os.tmpdir().

## Chưa kiểm chứng
- Only schema-v3 + single image clip on one track. Not covered: image + video mix/transitions, portrait/EXIF, alpha PNG, audio track, Windows/Linux (macOS only), packaged app.
- Other mutations not tried (e.g. `cli-import` rejecting images by extension).
- Setup note: my worktree had no `node_modules`/`vendor/ffmpeg`; I symlinked both to the main checkout (same as the other worktrees; gitignored or untracked-symlink, not committed).

## Còn lại
- Nothing blocking. Not pushed, no PR, not merged (per brief).

## Unresolved questions
1. The clip is injected by editing the project JSON because the CLI has no add-clip command. Acceptable for this test? Khuyến nghị: yes, keep; revisit if a CLI command for editing clips is ever added. Hệ quả nếu chọn sai: test depends on the project JSON shape, but validate in the same test would flag a shape break. Độ tin cậy: cao.
2. The test relies on a build in `out/` (like cli-launcher tests) and reads `out/main/cli.js`; a stale build gives stale results. Khuyến nghị: keep running it only under the out/ lock after `npm run build`, as CI already does for the other launcher tests. Hệ quả nếu chọn sai: a green run against an old build. Độ tin cậy: cao.
