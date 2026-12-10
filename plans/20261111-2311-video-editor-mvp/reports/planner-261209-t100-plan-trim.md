# T-100: plan trim (13b size cap, phase-14 Overview)

Date 2026-12-09. Edited only the two owned phase files plus this report. No git, no rm, no network.

## Đã thay đổi
- `phase-13b-adhoc-signed-app-build-verify-install.md`: 16458 -> 15338 bytes (cap 15360, margin 22).
  - Test-name prefixes factored once per list: `test_verifyDist_` (step 2), `test_installLocalApp_` (step 8), `test_runElectronBuilder_` (step 4). Counts match before/after (21 / 15 / 3 names); each name is now written without the prefix inside its list.
  - Prose compressed: Overview, Requirements Functional line (`[A8 S-0x]` tags stay in the steps; finding-to-step table stays in `reports/planner-261208-p13b-security-amend.md`, linked from Context Links), step 3/8 wording, redundant `[R-02]`/`[R-03]`/`[R-04]` tags in the step 8 implementation paragraph (the same tags remain on the tests), step 11 "gate:release sau cùng" (already last in the chain), Security Considerations "Không mạng" (duplicate of `publish: null`).
  - D2 bullet: dropped the pointer "S-02 ở P14 bước 8" (the S-02 bullet follows directly).
  - S-02 residual bullet: wording tightened only; CDHash, all 5 no-effect switches, both pre-JS effects (0700), rationale, revisit triggers, untested scope, both evidence paths kept.
- `phase-14-i18n-ux-polish-usability-perf.md` Overview (line 10): 11368 -> 11554 bytes. Now says steps 1-5, 8, 9 done; step 8 = code + unit T-084, packaged check T-096/T-097, S-02 closed under owner decision A 2026-12-09, Electron upgrade must rerun the drill (T-098 gate); steps 6 (QuickTime) and 7 (usability) pending, owner items. Matches step 8 and the Todo line.

## Đã kiểm chứng
- `wc -c`: 13b 15338, phase-14 11554, both under 15360.
- Pending-flag rg (`TODO`, `CÒN TREO`, `CHƯA phát hành` case-sensitive; `⏳`, `chờ chốt` case-insensitive) plus `TBD|appropriate|similar to|as needed`: 0 hits in both files.
- Kept verbatim and present (rg -c = 1 each): CDHash `df5780065b81e2082342c62e1d8530ae7b6bc8a8`, sentinel `dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX`, D2/`A8 S-00`, S-02 residual, `t096-p14-drill` and `t099-s02` report paths, T-098, `--renderer-cmd-prefix`, `--remote-debugging-pipe`, `0700`, OQ-014, "Chưa thử".
- Attestation: `/Users/nguyenvanmanh/AI-Workspace/.claude/state/plan-attestations/` does not exist, and no attest/plan file is under `.claude/state/`. Nothing to report or re-attest.

## Chưa kiểm chứng
- I did not diff every sentence against the original line by line; I checked facts by rg on the key tokens above and by test-name counts. Original copy: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/13b.before.md` (outside the repo).
- A reader who rg-searches a full test name (for example `test_verifyDist_fuse_wire_version_not_1_is_a_violation`) in 13b will no longer hit it; they must combine the list prefix with the suffix.
- No test was run; docs only.

## Còn lại
- Not in scope: `plan.md`, `progress.md`, `PROJECT_STATUS.md`. If PM wants the 13b/14 status text mirrored there, that is a separate task.
- Margin on 13b is 22 bytes; the next edit to 13b needs another trim or a split.
- Open question 1: the prefix-factoring convention in 13b. Khuyến nghị: keep it, add the full-name form only if the developer prefers to copy names verbatim. Hệ quả nếu chọn sai: a search for a full test name in the plan finds nothing, with a small risk that the skeptic flags a "name not found". Độ tin cậy: trung bình.
- Open question 2: whether to split 13b (cài/rollback steps 8-10 into a 13b-2 file) instead of trimming. Khuyến nghị: not now; split only if 13b grows again. Hệ quả nếu chọn sai: the 22-byte margin breaks on the next edit and forces an emergency trim. Độ tin cậy: cao.
