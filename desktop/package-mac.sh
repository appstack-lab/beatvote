#!/usr/bin/env bash
# Signs the macOS apps from electron-builder ad hoc and packs each into a disk image.
#   package-mac.sh <apps> <out>   # <apps>/{x64,arm64}/BeatVote.app and <apps>/version → <out>/*.dmg
# Runs in the mac stage of Dockerfile.desktop (rcodesign, mkfs.hfsplus, libdmg-hfsplus, ds_store).
#
# electron-builder cannot sign on Linux, and changing the bundle breaks Electron's own signature: Apple
# Silicon then refuses to start the app ("damaged"). rcodesign signs it again without a certificate.
# Gatekeeper still blocks the download once (not notarized); see docs/build.md.
#
# hdiutil (Apple) does not exist on Linux: mkfs.hfsplus makes an empty HFS+ volume, `hfsplus addall`
# fills it without mounting, and `dmg build` compresses it into a disk image (UDZO), like Firefox does.
set -euo pipefail
APPS=$(realpath "$1")
OUT=$(realpath -m "$2")
HERE=$(dirname "$(realpath "$0")")
VERSION=$(cat "$APPS/version")
WORK=$(mktemp -d)
mkdir -p "$OUT"

for arch in arm64 x64; do
  rcodesign sign "$APPS/$arch/BeatVote.app"

  stage="$WORK/$arch"
  mkdir -p "$stage"
  cp -a "$APPS/$arch/BeatVote.app" "$stage/"
  ln -s /Applications "$stage/Applications"
  python3 "$HERE/dmg-layout.py" "$stage/.DS_Store"

  # Room for the HFS+ catalog and journal-free metadata on top of the files.
  size_mb=$(($(du -sm "$stage" | cut -f1) * 11 / 10 + 20))
  truncate -s "${size_mb}M" "$WORK/$arch.hfs"
  mkfs.hfsplus -v BeatVote "$WORK/$arch.hfs" >/dev/null
  # clone_link keeps the symlinks inside the frameworks; copies would break the signature.
  hfsplus "$WORK/$arch.hfs" addall "$stage" --symlinks=clone_link >/dev/null
  dmg -c zlib -l 9 build "$WORK/$arch.hfs" "$OUT/BeatVote-$VERSION-mac-$arch.dmg" >/dev/null
done

rm -rf "$WORK"
