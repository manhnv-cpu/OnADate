## Summary
- Symptom: `tests/e2e/app/toast-pause-and-focus.spec.ts:23` fails at line 38 on main `ba118cd` (CI runs 51984921399 and 52060097819, 20.3 s each).
- Root cause: the OS mouse cursor of the desktop session reaches the e2e window and overrides Playwright's synthetic hover. Chromium fires a trusted `pointerleave` on the toast, the app correctly resumes the 8 s timer, and the toast expires while the test still believes it is hovered.
- Confidence: cao for the mechanism (reproduced locally with event evidence). For the two CI runs it is an inference from an identical signature: CI records no cursor or pointer events.
- Reproduction: at `ba118cd`, `npm run e2e:locked -- tests/e2e/app/toast-pause-and-focus.spec.ts --repeat-each=5` failed the hover test 5/5 (3 at line 33, 2 at line 38).
- Introduced by: not phase 05. Pre-existing test fragility: `5f71881` also fails (2/5), and `5f71881..ba118cd` changes nothing under `src/renderer/features/notifications`, this spec, or `tests/e2e/support`.
- Fix belongs in: the test side (`tests/e2e/support/launch-app.ts:27` or the spec, lines 30-35), owner: fullstack-developer.
- Blast radius: any e2e assertion that depends on hover staying put (`.hover()` appears in 3 spec files). One separate app edge case found: window blur releases the focus hold (below).

## Timeline
1. Toast raised, `toast.hover()` sends a CDP pointer move; `onPointerEnter` holds the toast (`ErrorToast.tsx:52`).
2. A real macOS mouse event for the window arrives. Chromium moves its hover target to the real cursor position.
3. `onPointerLeave` (`ErrorToast.tsx:53`) calls `releaseToast`; the timer runs on with about 7.7 s left.
4. The toast is dismissed about 7.7 s after that event, not after `page.mouse.move(2, 2)`.
5. Event before about 0.8 s: line 33 fails (about 14.3 s). Between about 0.8 s and 6.5 s: line 38 fails (about 20.3 s, the CI signature).

## Evidence
**Captured real event** (scratch spec, `ba118cd`, OS cursor stationary at screen (717,652), window content origin (15,65), toast at x 1012-1432, y 715-761):
```
{"t":5,"type":"toast-count","n":1}
{"t":301,"type":"pointerenter","target":"TOAST","screen":[1237,803],"trusted":true}
{"t":350,"type":"pointerleave","target":"TOAST","client":[702.74,587.72],"screen":[717.74,652.72],"trusted":true}
{"t":351,"type":"pointermove","target":"timeline-item","screen":[717.74,652.72]}
{"t":8057,"type":"toast-count","n":0}
```
- The leave coordinates equal the OS cursor (`screen.getCursorScreenPoint()`), not anything the test sent.
- Timer arithmetic matches: held after about 0.3 s, so about 7.7 s left; released at 350 ms; expected removal about 8054 ms; observed 8057 ms. The store's timing is correct and timers were not delayed in this run.

**One-variable injection** (copy of the test plus one `webContents.sendInputEvent({type:'mouseMove'})` from the main process during the hover):

| Injected at | Result, 3 runs each |
|---|---|
| 100 ms | 3/3 fail at line 33, 14.3 s |
| 3000 ms | 3/3 fail at line 38, 20.3 s (same as CI) |

**Window placement relative to the real cursor** (the test window was moved, never the mouse):

| Placement | Runs with a real `pointerleave` |
|---|---|
| default | 1/6 |
| cursor outside the window | 0/10 |
| cursor inside the window | 2/10 (both while the user was moving the mouse) |

Limit: the mouse was still during the whole "outside" batch, so 0/10 alone does not prove that placement is safe.

**Code path** (no defect for this symptom):
- `notify-store.ts`: `arm` clears the old timer before setting a new one; `holdToast` stores `leftMs - elapsed`; `releaseToast` re-arms only when no hold reason is left. No double timer.

**Same code, different result:** tree of `ba118cd` and `9b5d7c5` (PR #15 head) is identical (`73109fdbf680`). It passed on PR CI and failed twice on main (per the brief). So the difference is the environment, not the code.

**CI context:** the `error-context.md` left in the runner checkout (rerun) shows the same line 38, `Received: 0`. `pmset -g log` has trackpad `UserIsActive` entries at 12:04:32 and 16:01:04 local, close to both runs. They do not show movement inside the 8.5 s hover window. A stationary cursor was enough in the captured run above.

**Local pass rates** (they depend on the cursor, so the difference between commits means nothing):

| Commit | Hover test | Sibling focus test (`:42`) |
|---|---|---|
| `ba118cd` | 0/5 pass (line 33 x3, line 38 x2) | 4/5 pass (1 fail at line 53) |
| `5f71881` | 3/5 pass (line 33 x2), passes took 17.1-17.3 s | 5/5 pass |

## Hypotheses tested
| # | Hypothesis | Test | Result |
|---|---|---|---|
| 1 | Phase 05 preview work changes toast timing | Run `5f71881`; diff; timestamps | Rejected. Fails without phase 05; removal time exact |
| 2 | Store computes remaining time wrongly or leaves two timers | Read code; event timestamps | Rejected |
| 3 | Hold registered late (slow `hover()`) | Hover event at about 0.3 s in every instrumented run | Rejected |
| 4 | Real OS mouse event releases the hold | Event log with screen coordinates; injection | Confirmed |
| 5 | Window blur releases a hover hold | Not tested for hover | Open, not needed to explain the failure |
| 6 | Window blur releases the focus hold | `BrowserWindow.blur()` 100 ms after focusing the close button | Confirmed 3/3: toast gone at 8.5 s |

## Proposed fix (not applied)
**A (recommended): make the e2e window ignore OS mouse input.** In `launchApp`, after `firstWindow()`:
```ts
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setIgnoreMouseEvents(true));
```
- Addresses the cause for every spec; keeps real hit-testing through Playwright.
- Checked: with this call in a scratch copy, the hover test passed 3/3, so Playwright input still works.
- Not checked: that it blocks real cursor events (needs a person moving the mouse over the window), and the rest of the e2e and golden suites.
- To verify: run `diag.spec.ts` with the call added while moving the mouse over the window. Expect no `pointerleave` at the cursor's screen position.

**B (fallback, this test only): hold and release with DOM events.** `toast.dispatchEvent('pointerover')` instead of `hover()`, and `toast.dispatchEvent('pointerout')` instead of `page.mouse.move(2, 2)`.
- Checked: passed 3/3 with a foreign mouse move injected at 3 s.
- Loses the check that the toast is actually hoverable. A real cursor crossing the toast itself could still release it.

Not recommended: longer waits, wider tolerances or retries. They leave the cause in place.

**Regression coverage:** the timer logic already has unit tests (`tests/unit/renderer/notifications/notify-store.test.ts`, not run here). The harness fix is verified by the check under A.

**Separate app edge case (not this failure).** `ErrorToast.tsx:60-65` treats a window blur like focus leaving the toast: the timer resumes while `document.activeElement` is still the close button. From reading line 64, `focused.current` is also cleared, so focus would probably not be restored when the toast goes (not tested). This is the likely cause of the single line-53 failure; that run was not instrumented. Possible change: return early in `onBlur` when `document.activeElement === e.target` (not tested). Test to add: focus the close button, blur the window, wait more than 8 s, expect the toast to remain.

## Risks and side effects of the fix
- A: a developer can no longer click inside an e2e window by hand while debugging; consider an opt-out env variable.
- A: does not stop the window losing focus, so the line-53 case remains.
- B: weakens what the test proves about real hover.

## Artifacts
- Scratch specs: `/private/tmp/claude-501/s/268136240296/scratchpad/toast-scratch-specs/` (temporary; drop into `tests/e2e/zz-scratch/` to rerun).
- Logs in `/private/tmp/claude-501/s/268136240296/scratchpad/`: `toast-ba118cd.log`, `toast-5f71881.log`, `diag-default.log`, `diag-cursor-inside.log`, `diag-cursor-outside.log`, `inject.log`, `candidates.log`, `focus-probe.log`.
- Both temporary worktrees were removed. No repo source or test was edited, nothing committed.

## Questions for the user
1. Fix at harness level (A) or only in this spec (B)?
   - Khuyến nghị: A, after the mouse-moving check.
   - Hệ quả nếu chọn sai: if A does not block OS events, main keeps failing at random; if only B, other hover specs stay exposed.
   - Độ tin cậy: trung bình (input still works is tested; blocking is not).
2. Fix the window-blur release of the focus hold now, or open a separate ticket?
   - Khuyến nghị: separate ticket; keep this fix test-only.
   - Hệ quả nếu chọn sai: deferring leaves the sibling test able to flake when the window loses focus, and a user who switches apps can lose the toast and its focus return. Bundling widens a CI unblock into an app change.
   - Độ tin cậy: cao for the release itself, trung bình that it caused the line-53 failure.
