#!/usr/bin/env bash
# patch PASCAL3D: build the 🧊 3D model page into ../pascal3d/ (served at crm.grayco-cs.com/pascal3d/).
#   bash pascal3d-app/build.sh            (P3D_BUILD_DIR=<folder> to reuse an install; it is outside the repo)
# The install and the build happen in a scratch folder — node_modules never land in the repo. Only the built page
# (index.html) and its content-hashed files (assets/) are copied into pascal3d/; vite never empties pascal3d/.
# Netlify does not run this (its build command stays `node tools/build_split.mjs --deploy`): commit pascal3d/ with the source.
set -euo pipefail
APP="$(cd "$(dirname "$0")" && pwd)"
REPO="$(dirname "$APP")"
OUT="$REPO/pascal3d"
B="${P3D_BUILD_DIR:-$(mktemp -d -t p3dbuild.XXXXXX)}"
mkdir -p "$B"
# the source (never node_modules / dist) into the scratch folder
# (vendor/pascal is GrayCo's own copy of Pascal's MIT source — patch P3DELEC; it is refreshed whole, so the old copy goes first)
rm -rf "$B/vendor"
( cd "$APP" && tar --exclude=node_modules --exclude=dist -cf - . ) | ( cd "$B" && tar -xf - )
cd "$B"
if [ ! -d node_modules/three ] || [ ! -d node_modules/@react-three/fiber ]; then
  if [ -f package-lock.json ]; then npm ci --legacy-peer-deps --ignore-scripts --no-audit --no-fund; else npm install --legacy-peer-deps --ignore-scripts --no-audit --no-fund; fi
fi
# Pascal's own fixes to three.js and three-bvh-csg (MIT, from the Pascal repo's patches/), applied once
for p in three three-bvh-csg; do
  f="$(ls patches/${p}@*.patch | head -1)"
  if patch -p1 --dry-run -R -s -f -d "node_modules/$p" < "$f" >/dev/null 2>&1; then :; else patch -p1 -s -f -d "node_modules/$p" < "$f"; fi
done
rm -rf dist
P3D_OUT="$B/dist" npx vite build
# copy in: hashed files first, then the page that names them; drop hashed files the new page no longer uses
mkdir -p "$OUT/assets"
cp -n dist/assets/* "$OUT/assets/" 2>/dev/null || true
for f in dist/assets/*; do cmp -s "$f" "$OUT/assets/$(basename "$f")" || cp "$f" "$OUT/assets/"; done
cp dist/index.html "$OUT/index.html"
cp "$APP/LICENSE-PASCAL.txt" "$OUT/LICENSE-PASCAL.txt"
# three.js's own Draco / Basis decoders (MIT) at fixed names — the 3D loaders ask for these by name, never a CDN
mkdir -p "$OUT/decoders/draco" "$OUT/decoders/basis"
cp node_modules/three/examples/jsm/libs/draco/gltf/draco_wasm_wrapper.js node_modules/three/examples/jsm/libs/draco/gltf/draco_decoder.wasm "$OUT/decoders/draco/"
cp node_modules/three/examples/jsm/libs/basis/basis_transcoder.js node_modules/three/examples/jsm/libs/basis/basis_transcoder.wasm "$OUT/decoders/basis/"
for f in "$OUT"/assets/*; do [ -e "dist/assets/$(basename "$f")" ] || rm -f "$f"; done
# keep the lock file with the source
[ -f "$APP/package-lock.json" ] || cp package-lock.json "$APP/package-lock.json"
echo "built → $OUT ($(du -sh "$OUT" | cut -f1)); scratch folder: $B"
