#!/bin/bash
# Stage relocatable ffmpeg, verify it, build the UNSIGNED arm64 dmg. No certificate, no keychain, no notarization.
# usage: bash spike/sign/build-unsigned-dmg.sh      -> spike/sign/dist/BETO-0.0.1-arm64.dmg
set -euo pipefail
cd "$(dirname "$0")"
[ -d node_modules/electron-builder ] || npm install --no-audit --no-fund
bash stage-ffmpeg.sh
bash verify-staging.sh staging/ffmpeg
unset ELECTRON_RUN_AS_NODE
export CSC_IDENTITY_AUTO_DISCOVERY=false
rm -rf dist
npx electron-builder --config electron-builder.yml --mac dmg --arm64 --publish never
ls -l dist/*.dmg
