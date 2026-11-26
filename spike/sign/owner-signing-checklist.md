# E5 owner checklist: sign inside-out, notarize, staple, verify on macOS 13

Prepared by the spike; NOT executed (no Developer ID on the build machine, no notarization credentials). Status until you run it: BLOCKED (awaiting owner signing).
Run on the Mac that holds the Developer ID Application certificate, from `src/OnADate/spike/sign`. Placeholders in `<...>` are yours; never paste them into the repo.

## 0. Pre-flight
```bash
security find-identity -v -p codesigning | grep "Developer ID Application"      # must list your identity
export ID="Developer ID Application: <NAME> (<TEAMID>)"                          # exact string from the line above
export ENT="$PWD/entitlements.mac.plist"
xcrun notarytool store-credentials "beto-notary" --apple-id "<APPLE_ID>" --team-id "<TEAMID>"   # prompts for the app-specific password; keychain only
bash build-unsigned-dmg.sh            # stages relocatable ffmpeg, verifies it, builds dist/mac-arm64/BETO.app + unsigned DMG
export APP="$PWD/dist/mac-arm64/BETO.app"
```

## 1. Sign inside-out (innermost first; every item `--options runtime --timestamp`, never `--deep` to sign)
```bash
sign() { codesign --force --options runtime --timestamp --sign "$ID" "$@"; }
R="$APP/Contents/Resources/ffmpeg"
F="$APP/Contents/Frameworks"
# 1a. our ffmpeg dylibs, then the two executables
sign "$R"/lib/*.dylib
sign --entitlements "$ENT" "$R/bin/ffmpeg" "$R/bin/ffprobe"
# 1b. Electron's nested code: dylibs, framework helpers, frameworks
sign "$F/Electron Framework.framework/Versions/A/Libraries/"*.dylib
for h in "$F/Electron Framework.framework/Versions/A/Helpers/"*; do [ -f "$h" ] && sign "$h"; done
for fw in "Electron Framework" Mantle ReactiveObjC Squirrel; do sign "$F/$fw.framework"; done
# 1c. helper apps, then the main app (entitlements on every executable that runs JS)
for a in "BETO Helper" "BETO Helper (GPU)" "BETO Helper (Plugin)" "BETO Helper (Renderer)"; do sign --entitlements "$ENT" "$F/$a.app"; done
sign --entitlements "$ENT" "$APP"
codesign --verify --deep --strict --verbose=2 "$APP" && echo VERIFY_OK       # expected exit 0
codesign -dvv "$APP" 2>&1 | grep -E "flags|Authority|TeamIdentifier"          # flags must contain 'runtime'
```
Alternative: `npx electron-builder --config electron-builder.yml --mac dmg --arm64 -c.mac.identity="<NAME> (<TEAMID>)"` signs Electron parts itself, but confirm afterwards that `Contents/Resources/ffmpeg/**` are signed with `codesign -dvv` (extraResources are the part most often missed). Inspect: `codesign -dvv "$R/bin/ffmpeg" "$R"/lib/libavcodec.63.dylib`.

## 2. DMG, sign, notarize, staple
```bash
# notarize the app first (zip with ditto, not zip -r)
ditto -c -k --keepParent "$APP" dist/BETO-app.zip
xcrun notarytool submit dist/BETO-app.zip --keychain-profile "beto-notary" --wait     # expect: status: Accepted
xcrun notarytool log <SUBMISSION_ID> --keychain-profile "beto-notary"                # only if Invalid; read the issue list
xcrun stapler staple "$APP" && xcrun stapler validate "$APP"
# build the DMG from the stapled app, sign + notarize + staple the DMG too
npx electron-builder --config electron-builder.yml --prepackaged "$APP" --mac dmg --arm64 -c.mac.identity="<NAME> (<TEAMID>)" -c.dmg.sign=true
codesign --sign "$ID" --timestamp dist/BETO-0.0.1-arm64.dmg          # only if electron-builder did not already sign it
xcrun notarytool submit dist/BETO-0.0.1-arm64.dmg --keychain-profile "beto-notary" --wait
xcrun stapler staple dist/BETO-0.0.1-arm64.dmg && xcrun stapler validate dist/BETO-0.0.1-arm64.dmg
ls -l dist/*.dmg                                                       # record the size (OQ-014; unsigned spike build = 130,540,245 B)
```

## 3. On the clean macOS 13 VM (UTM or Tart, Apple Silicon host)
```bash
# get the DMG onto the VM so it carries the quarantine flag (download via browser/AirDrop, or set it by hand):
xattr -w com.apple.quarantine "0081;$(printf %x $(date +%s));Safari;" BETO-0.0.1-arm64.dmg
open BETO-0.0.1-arm64.dmg                  # drag BETO.app to /Applications (or ~/Applications)
spctl --assess --type execute -vv /Applications/BETO.app         # expected: accepted  source=Notarized Developer ID
echo "spctl exit=$?"                                              # expected 0
codesign --verify --deep --strict --verbose=2 /Applications/BETO.app; echo "codesign exit=$?"   # expected 0
/Applications/BETO.app/Contents/MacOS/BETO; echo "stub exit=$?"   # expected: ffmpeg: ok ... / ffprobe: ok ... / exit 0
/Applications/BETO.app/Contents/Resources/ffmpeg/bin/ffmpeg -f lavfi -i testsrc2=d=2 -c:v h264_videotoolbox /tmp/vt.mp4; echo "vt exit=$?"
log show --last 2m --predicate 'process == "BETO" OR process == "ffmpeg" OR subsystem == "com.apple.securityd"' | grep -iE "library validation|code signature|killed"   # expect no hits
```

## 4. If it fails
| Symptom | Likely cause | Fix |
|---|---|---|
| ffmpeg dies "code signature ... Team ID" / `Library not loaded ... different Team ID` | library validation, a dylib is not signed by your ID | re-sign all `Resources/ffmpeg/lib/*.dylib` (step 1a); last resort add `com.apple.security.cs.disable-library-validation` to the plist |
| notarytool `Invalid`, "not signed with a valid Developer ID" / "no secure timestamp" / "hardened runtime not enabled" | an unsigned or non-runtime nested binary | `notarytool log`, sign the listed path with `--options runtime --timestamp` |
| notarytool "binary uses an SDK older than 10.9" | none of ours (Electron 45 and ffmpeg 9 are new) | n/a |
| `spctl` says "rejected / source=Unnotarized Developer ID" | staple missing or app modified after stapling | re-staple; do not touch the bundle after signing |
| App crashes at launch on VM, console shows JIT / `EXC_BAD_ACCESS` | entitlements not applied to helpers | confirm `codesign -d --entitlements - "<helper>.app"` shows allow-jit |

## 5. Record back
Paste into the P00 report: `spctl` line + exit, `codesign --verify` exit, `notarytool` status, final DMG size (bytes), macOS build of the VM (`sw_vers`). Set E5 PASS only with `accepted` and both exits 0.
