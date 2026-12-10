# T-099: record owner decision S-02 Q1 (option A)

Date 2026-12-09. Trigger: owner said "Làm theo khuyến nghị" on S-02 Q1. I ran no test, no git, no build. Facts read from `reports/fullstack-developer-261209-t096-p14-drill-build-and-switch-marker-test.md` (T-096 + T-097 follow-up) and `progress.md`. I did not open `code-reviewer-261209-t084-switch-guard-review.md` or `PROJECT_STATUS.md` (brief named them as facts; T-096 report cites M1).

## Đã thay đổi
- `phase-13b-adhoc-signed-app-build-verify-install.md:93` new Risk Assessment bullet "S-02 residual — chủ sản phẩm chấp nhận 2026-12-09 (phương án A)": app path, CDHash `df5780065b81e2082342c62e1d8530ae7b6bc8a8`, no effect from 5 switches, 2 pre-JS effects (log-file create/truncate, user-data-dir empty 0700 dirs), rationale, revisit triggers, untested scope, evidence links.
- `phase-14-i18n-ux-polish-usability-perf.md:33` step 8: appended the packaged-check evidence and the S-02 closure under A, with the T-098 gate.
- `phase-14-i18n-ux-polish-usability-perf.md:39` Todo item step 8: `[ ]` to `[x]`, evidence path, closure, T-098 gate.
- `progress.md:676-687` new entry "T-099 owner decision S-02 Q1 (option A)": step 8 done, S-02 closure done, residual, supersede note, `Phase status:` line (unchanged: 14h partial, 14 partial, 13b partial), Blockers without S-02 closure.
- This report.

## Đã kiểm chứng
- Literal rg (`TODO`, `CÒN TREO`, `CHƯA phát hành` case-sensitive; `⏳`, `chờ chốt` case-insensitive) on the three edited files: 0 hits after the edits. First pass with `-i` on everything hit only "Todo List" headings and "todo" prose; not flags.
- No pending-marker wording copied; the history is in past tense.
- Facts in the new text match the T-096/T-097 tables: CDHash, rc 1, five switches without effect (port, pipe, renderer prefix, gpu launcher, utility prefix), log-file create/truncate, nested user-data-dir 0700 empty.
- Not edited: `PROJECT_STATUS.md`, code, tests, `docs/**`, `dist/**`, `plan.md`, other phase files.

## Chưa kiểm chứng
- I did not re-run any drill; every result is the developer's own report.
- Renderer-prefix had no positive control (T-097 ruling); `open --args` path untested; rest of the Chromium switch list untested. All three are written in the entry.
- "T-098 gate" is from the brief as an Electron-upgrade gate; I found no T-098 text in `progress.md` and did not open `PROJECT_STATUS.md` for it.
- plan.md attestation: no `plan-attestations` file was checked; progress notes say none exists. Phase files were edited under the brief's explicit instruction (OWNED), so the rule-3 default "do not edit phase-*.md" was overridden by the brief. If an attestation exists, the hook will show DRIFTED until re-attested (not run).

## Còn lại
- Size: `phase-13b` is now 16458 bytes (was 15269), over the 15 KB cap in `plan-organization.md` (15360). It was already above 15000. Fix is a planner cut of repetition in that file; I did not trim sections outside my brief.
- Old lines left as history, not rewritten (append-only ledger): `progress.md:612` ("implemented + test"), `:636` ("S-02 stays open until then"), `:658` (Blockers with "S-02 closure"). The new entry supersedes them in writing. A reader grepping `S-02` sees the superseding entry at 676+. If you want those three lines edited in place, say so.
- `phase-14-i18n...md:10` Overview status still reads "bước 8 xong mã, kiểm tay bản đóng gói thuộc chủ sản phẩm" (outside the sections I may edit). Now stale.
- `PROJECT_STATUS.md` rows T-084, T-096 need the closure (PM owns it).
- Optional ticket: release-gate script re-running the T-097 probes (T-097 Q2). Owner may delete 3 `.ips` crash reports in `~/Library/Logs/DiagnosticReports` by hand.

## Câu hỏi mở
- Q1: edit the three old S-02 lines in `progress.md` in place? Khuyến nghị: no, keep the append-only history; the supersede note covers it. Hệ quả nếu chọn sai: if a tool or reader reads only old rows, it sees S-02 open; low impact since `Phase status:` is unchanged and the latest entry is the one used. Độ tin cậy: trung bình.
- Q2: who trims `phase-13b` below 15 KB, and may the Overview line in phase-14 (line 10) be refreshed? Khuyến nghị: planner, in one pass, with attestation re-check if a file exists. Hệ quả nếu chọn sai: the debate or plan checks flag the oversize file, and phase-14 Overview contradicts its own Todo. Độ tin cậy: cao.
- Q3: add the release-gate drill ticket now or at T-098? Khuyến nghị: at T-098, since the revisit trigger is the Electron upgrade. Hệ quả nếu chọn sai: an upgrade could move a launcher prefix before JS unnoticed. Độ tin cậy: trung bình.
