# docs-manager report: design-guidelines + app-icon (2026-12-09)

## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/docs-manager-261209-design-guidelines-app-icon.md
- Mode: update · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate
- Docs changed:
  - docs/design-guidelines.md: new, 145 lines (rules list, tokens by group, controls, icons, floating panels, toolbar and primary-button rule, typography guidance, not-covered list).
  - docs/DEVELOPMENT_GUIDELINES.md:50: `app-icon` added after `info-plist` in the verify:dist check list, plus one sentence on what it checks (CFBundleIconFile via plutil, regular file in Contents/Resources, sha256 = build/icon.icns, source scripts/release/verify-dist-checks.mjs).
- Verified against: src/renderer/app/tokens.css, app.css, icons.tsx, Toolbar.tsx, toolbar-registry.ts, toolbar-action-types.ts, builtin-toolbar-actions.ts, Panel.tsx, AppShell.tsx; src/renderer/index.html; features/{timeline,preview,export,project,text}/*.css and toolbar-actions.ts; timeline-view-model.ts; tests/unit/renderer/app/design-tokens.test.ts; tests/e2e/text/toolbar-layout.spec.ts (primary test); scripts/release/verify-dist.mjs:43-44, verify-dist-checks.mjs:68-83; reports T-075 §3/§4, T-067 §4.
- Gaps:
  - Item 3: no docs index and no `README.md` in the repo root (`ls` shows only PROJECT_README.md, which is out of my write scope). No index line added.
  - Contrast ratios not restated as numbers; the doc lists the token pairs the test enforces. I did not run the test.
  - Tests and e2e specs were read, not run; the doc says "checked by" a test only where the test file contains the assertion.
  - Typography and spacing section is guidance from T-067 §4, labelled as not enforced. Code-observed sizes (11/12/15/22, 160 px header, track heights) match it; 13 px body and 4/16/24/32 steps not checked in CSS.
  - Changelog row for the new doc: project-manager owns it.
- Stale found, not fixed:
  - docs/DEVELOPMENT_GUIDELINES.md:5 status says PARTIAL and its listed sections do not mention UI/design; not touched.
  - Tokens declared but unused anywhere in `src/` outside tokens.css: `--lane-alt`, `--primary-hi`, `--glow`, `--stage-surround`, `--deck-tx2`, `--gain-line` (listed in the new doc). `--trim-handle` is not in the test's REQUIRED_TOKENS list.
  - docs/TECHNICAL_DESIGN.md:194 and docs/ARCHITECTURE_DECISIONS.md:101 describe bundled fonts (Be Vietnam Pro etc.); not checked against the UI-font rule here.
- Needs decision: see below.

## Questions
1. Add a docs index line? There is no docs index and no root `README.md`.
   - Khuyến nghị: leave as is; add a link from `PROJECT_README.md` (main session owns it) if a pointer is wanted.
   - Hệ quả nếu chọn sai: the guidelines file is undiscoverable except by name; creating a README.md only for one line would add a second top-level readme beside PROJECT_README.md.
   - Độ tin cậy: cao.
2. The 6 unused tokens (see Stale): remove from tokens.css or keep for later phases (14e/14f)?
   - Khuyến nghị: keep until 14f ships, then prune; the test REQUIRED_TOKENS list requires 5 of them, so removal needs a test edit.
   - Hệ quả nếu chọn sai: dead tokens mislead people into thinking a role exists; removal too early forces a re-add.
   - Độ tin cậy: trung bình.
