#!/usr/bin/env bash
# patch P3DELEC: refresh GrayCo's own copy of Pascal Editor's MIT source (pascal3d-app/vendor/pascal/) from a clone of
# https://github.com/pascalorg/editor at a release tag. Only the six packages the 3D page is built from are copied, and from them
# only the runtime source: no tests, fixtures, goldens, benches, scripts, translation catalogs (.po), or Pascal's own
# CLAUDE.md / GEMINI.md / AGENTS.md / skills / docs / apps / pictures (Pascal's ASSETS.md does not license those for reuse).
#   git clone --depth 1 --branch @pascal-app/core@1.1.6 https://github.com/pascalorg/editor.git <tmp>/pascal-src
#   bash pascal3d-app/vendor-pascal.sh <tmp>/pascal-src
# GrayCo's own changes live in pascal3d-app/src (and are marked "GrayCo" where a vendored file had to change): after a refresh,
# re-apply them (git diff of vendor/ shows them) and update NOTICE.
set -euo pipefail
SRC="$(cd "$1" && pwd)"
APP="$(cd "$(dirname "$0")" && pwd)"
OUT="$APP/vendor/pascal"
PKGS="core viewer editor nodes geometry-script ifc-converter"
rm -rf "$OUT"; mkdir -p "$OUT/packages"
for p in $PKGS; do
  mkdir -p "$OUT/packages/$p"
  ( cd "$SRC/packages/$p" && find src package.json LICENSE -type f \
      ! -name '*.test.*' ! -name '*.spec.*' ! -name '*.bench.*' ! -name '*golden*.json' ! -name '*.test-fixture.*' \
      ! -name '*.po' ! -name '*.map' ! -name 'CLAUDE.md' ! -name 'AGENTS.md' ! -name 'GEMINI.md' ! -name '*.md' \
      ! -path '*__tests__*' ! -path '*/test/*' ! -path '*/tests/*' ! -path '*__fixtures__*' ! -path '*/fixtures/*' ! -path '*__bench__*' \
      ! -path '*/test-support/*' ! -path '*/test-utils/*' ! -path '*/skills/*' -print0 2>/dev/null \
    | tar --null -T - -cf - ) | ( cd "$OUT/packages/$p" && tar -xf - )
done
cp "$SRC/LICENSE" "$OUT/LICENSE"
SHA="$(git -C "$SRC" rev-parse HEAD 2>/dev/null || echo unknown)"
DATE="$(git -C "$SRC" log -1 --format=%cs 2>/dev/null || echo unknown)"
cat > "$OUT/NOTICE" <<NOTE
Pascal Editor — vendored source (MIT licence, see LICENSE in this folder)

Upstream:  https://github.com/pascalorg/editor
Release:   @pascal-app/* 1.1.6
Commit:    $SHA ($DATE)
Packages:  $PKGS  (packages/<name>/src + package.json + LICENSE)

Left out on purpose: Pascal's apps, docs, wiki, fixtures, tests, benches, translation catalogs (.po), CLAUDE.md, GEMINI.md,
AGENTS.md, skills, and every picture / model / sound under assets/ and public/ (Pascal's ASSETS.md does not license them).

GrayCo's changes are in pascal3d-app/src (GrayCo defaults: feet and inches, US wall types, ceiling heights, doors and windows,
roof pitch as rise over 12; and the Electrical layer). Where a vendored file itself had to change, the line says "GrayCo".
Refreshed with pascal3d-app/vendor-pascal.sh.
NOTE
echo "vendored → $OUT ($(du -sh "$OUT" | cut -f1), $(find "$OUT" -type f | wc -l) files)"
