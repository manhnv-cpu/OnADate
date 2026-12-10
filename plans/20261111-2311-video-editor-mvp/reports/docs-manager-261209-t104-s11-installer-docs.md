## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/docs-manager-261209-t104-s11-installer-docs.md
- Mode: update (S-11, T-104 part 2) · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate
- Docs changed: docs/DEVELOPMENT_GUIDELINES.md, installer bullet only (lines 57-61; file 67 -> 68 lines). Line 57: added the 3-line `[install-verify]` sentence. Line 58: exit-1 list now includes `.new`. Old line 59 (`.old` refusal) replaced by three bullets: Leftovers, Replaced build, Old backups.
- Verified against: scripts/release/install-local-app.mjs (read in full, 144 lines); T-104 S-10 developer report. `rg` over scripts/ and docs/ for prune/app-backup/replaced-.
- Gaps: none for the four required statements. The `ditto` fallback is marked `(untested here; the owner does it)` in the doc; not run (forbidden to install).
- Stale found, not fixed: none seen in the touched lines. Other sections not read for staleness.
- Needs decision: none.

## Claim -> evidence (install-local-app.mjs)
- Exactly 3 `[install-verify]` lines on success: `verifySource` at :63 (source), :79 (staging), :89 (new dest); each prints `[install-verify] exit N` at :123. Cleanup makes no `verifySource` call (:105 uses `cdhash` + `intact`). Success returns only after :89 passes, so all 3 are exit 0.
- `exit 1` line only on failed run: :63 -> stop(1) ; :79 -> stop(1); :89 throws -> catch :90-101 returns 3 if `denied(e)` (EPERM/EACCES, :38), else 1. The :89 throw is a plain Error, so it gives code 1; code 3 comes from a rename EPERM or ditto EPERM (:124).
- Leftovers refuse with exit 1, nothing changed: stale list :71 (`<dest>.old`, `<dest>.new`, `backupDir/*.old`), refusal :72, before any move (:74).
- `.new` = verified new build from a stuck restore: :97-99 (`rename(staging, dest.new)` only when undo has stuck moves). "Rename it to use it": inferred from the comment at :98 and the message at :99. The doc says rename to `BETO.app`.
- `.installing` deleted by next run: `remove(staging)` at :77; also named in the message at :95.
- Cleanup rule: `sameBuild` :105 (both CDHashes non-null and equal, `intact(y)`); `intact` = `codesign --verify --deep --strict` at :125. Kept path and message :110-112; exit 0 at :116.
- "Copy that stays": `to.slice(0,-4)` at :109 = dest on same-version rollback, backup slot on upgrade (per S-10 report).
- `-replaced-` never pruned: no code deletes them; `rg prune|replaced-` finds only :110 and test helper. Files touched in backupDir are only `*.old` and the backup slot (:85-86).
- "could not clean up X.old" = install good: catch at :113 only adds a note; return code 0 at :116. Next run refuses while it exists: :71.
- Old backup refused as source: `verifySource(src)` at :63 -> stop(1). Run via `ditto <backup> /Applications/BETO.app` is the manual fallback requested by the caller (not in the script).

## Unresolved questions
1. The doc says "rename `<dest>.new` to `BETO.app`" while the script only names it as kept (:99) and the stale message says "check it, move it away" (:72). Is "rename to use it" the intended recovery?
   - Khuyến nghị: keep it as written (the caller specified it); if the owner prefers a re-run of the script from a good source, change the line.
   - Hệ quả nếu chọn sai: owner might rename a `.new` that is not the build they want; the app was verified at :79 so the risk is wrong version only.
   - Độ tin cậy: medium-high.
