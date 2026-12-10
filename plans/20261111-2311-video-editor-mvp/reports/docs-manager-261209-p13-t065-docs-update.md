## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/docs-manager-261209-p13-t065-docs-update.md
- Mode: update · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate (not git)
- Docs changed (all under docs/, line counts after: API_CONTRACT 188, ARCHITECTURE_DECISIONS 127, DEVELOPMENT_GUIDELINES 60, SYSTEM_ARCHITECTURE 98, TECHNICAL_DESIGN 194; all < 800):
  - docs/TECHNICAL_DESIGN.md: line 110 rewritten to the A3 chain (item 1) plus S-02 rules and the T-065 audio guard; module table row `main/updater` -> `main/update` + `main/app`; config section (build/release secrets, ADR-007); external-services rows (notarization, update feed).
  - docs/API_CONTRACT.md: new bullet with `audio-gap-too-long`, `audio-offset`, `audio-probe-failed` (item 2); error-codes row `FFMPEG_EXIT_NONZERO` points to it; Updater table + note (fixed answers, no feed, no event sender, no renderer caller); `app:getInfo` note; Changelog row 2026-12-09 (version stays 4).
  - docs/ARCHITECTURE_DECISIONS.md: ADR-007 added (Accepted 2026-12-08); ADR-006 status -> "Superseded (for personal-use builds) by ADR-007"; header paragraph sentence about ADR-006 replaced.
  - docs/SYSTEM_ARCHITECTURE.md: summary bullet (line 13), context diagram (3 update/notary edges replaced by one Builder edge), `Updater` node label, Deployment view packaging/signing/update bullets. These were not in the brief but contradicted ADR-007 (same surface).
  - docs/DEVELOPMENT_GUIDELINES.md: modal rule (`aria-modal="true"`) in Coding conventions (item 5); new section "Release build, verify and local install" (item 6); fixed the stale line "`test:golden` and `dist` ... have no locked variant" (`dist` is locked in package.json).
- Verified against: src/shared/export-compiler/{audio-chain,export-limits,filter-option-schema,validate-filter-script,compile-export}.ts, src/main/export/{export-audio-guard,export-service}.ts, src/main/jobs/{job-errors,job-finalize}.ts, src/main/app/{app-ipc,app-info-service}.ts, src/main/update/{update-ipc,update-service}.ts, src/shared/{ipc-contract,ipc-schemas,ipc-error-codes}.ts, src/renderer/lib/modal-open-guard.ts, src/renderer/features/about/{index,AboutDialog,load-about-info}.tsx/ts, electron-builder.yml, package.json, build/entitlements.empty.plist, scripts/release/{run-electron-builder,install-local-app,verify-dist,after-pack-remove-default-app}.mjs, scripts/build-tools/with-out-lock.mjs, plans phase-13/13c files (Owner duyệt section) and the security-auditor report (verdict line). Paths cited in docs checked with `test -e`: all exist.
- Gaps:
  - Item 2 said "audio-offset (if present)": it is present (export-audio-guard.ts:55), documented.
  - Item 4: no new IPC channels from T-068; `app:getInfo` and `update:*` already existed in contract v4. Documented the real behaviour instead. The renderer has no caller of `update:check`/`update:install`, and no main code sends `update:available`/`update:downloaded` (rg over src, non-test).
  - Plan vs code: the 13c cert runbook `scripts/release/self-signed-cert-runbook.md` and `build/entitlements.option-b.plist` do not exist; 13c is described as optional/not done. ADR-007 does not claim AC-035 or AC-042 passed (not read from any evidence; `dist/app-backup/` holds BETO-0.1.0.app and BETO-0.1.1.app, so an install was run at least twice, results not read).
  - Code vs plan: package.json `dist` is locked under with-out-lock (the old guideline line said it was not); followed the code.
  - Not run (owner rule: no builds/tests): none of the new commands were executed; they are cited from script headers and code. `npm run verify:dist -- <path>` argument passing is untested (the script reads `argv[2]`).
  - Changelog/roadmap rows (project-manager): T-065 audio A3 chain + guard, T-068 About + update stub, T-070 modal guard, T-072 ad-hoc build/install, ADR-007 accepted. Not touched by me.
- Stale found, not fixed:
  - docs/SYSTEM_ARCHITECTURE.md line 67 Main row still says "cache, update" (harmless).
  - docs/TECHNICAL_DESIGN.md Open questions (OQ-008, OQ-003 mentions elsewhere in requirements/*) not reviewed; OQ-008 (update mechanism) and OQ-003 are probably moot after ADR-007; requirements/ is out of write scope.
  - docs/API_CONTRACT.md row for `update:check` still lists `UPDATE_NETWORK_ERROR`, `UPDATE_SIGNATURE_INVALID` (kept: they stay in the contract's error list; annotated "code does not return it").
  - PROJECT_README.md is the generic agent-framework readme, no BETO content; no README.md exists. Nothing to update.
- Needs decision: see below.

## Questions
1. Should requirements (FRD FR-031, OQ-008, OQ-003, AC-042 wording) be amended to match ADR-007? Outside my write scope; docs now say FR-031 is "narrowed: no auto-update".
   - Khuyến nghị: yes, ask project-manager/PM to record FR-031 as descoped for personal builds and close OQ-008/OQ-003 as moot.
   - Hệ quả nếu chọn sai: requirements keep promising an auto-update the code deliberately lacks; an acceptance check could fail a stub that is intended.
   - Độ tin cậy: medium (the owner decision 2026-12-06 is cited only in code comments and the plan, I did not read the requirements text).
2. ADR-007 is marked Accepted 2026-12-08 as instructed (owner approved the P13 plan Q1-Q4). The ADR text itself (D2 hardenedRuntime false, ad-hoc, local install) was approved through the plan and auditor conditions, not as a stand-alone ADR vote.
   - Khuyến nghị: keep Accepted; owner confirms at the next sync (CLAUDE.md §6: ADR changing infrastructure needs human approval).
   - Hệ quả nếu chọn sai: if owner meant plan approval only, an Accepted ADR overstates the approval; low risk, easy to flip to Proposed.
   - Độ tin cậy: high on the dates and Q1-Q4 (plan phase-13 "Owner duyệt"), medium on the ADR-level approval.
3. AC-035/AC-042 results are not recorded in the ADR. Add a line once the owner or tester confirms the smoke install?
   - Khuyến nghị: add after confirmation, from PROJECT_STATUS/tester evidence, not before.
   - Hệ quả nếu chọn sai: writing it early states an unverified pass; leaving it out only costs one line later.
   - Độ tin cậy: high.
