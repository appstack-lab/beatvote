#!/usr/bin/env bash
# Renders the launcher icons and splash screens in mobile/android from the SVGs here.
# Needs rsvg-convert (librsvg) and ImageMagick. Run after changing an SVG and commit the PNGs.
set -euo pipefail
cd "$(dirname "$0")"
RES=../android/app/src/main/res
declare -A DENSITY=([mdpi]=1 [hdpi]=1.5 [xhdpi]=2 [xxhdpi]=3 [xxxhdpi]=4)

for d in "${!DENSITY[@]}"; do
  s=${DENSITY[$d]}
  px() { awk "BEGIN { printf \"%d\", $1 * $s }"; }
  rsvg-convert -w "$(px 48)" icon.svg -o "$RES/mipmap-$d/ic_launcher.png"
  rsvg-convert -w "$(px 48)" icon-round.svg -o "$RES/mipmap-$d/ic_launcher_round.png"
  rsvg-convert -w "$(px 108)" icon-foreground.svg -o "$RES/mipmap-$d/ic_launcher_foreground.png"
done

# Splash: the icon centred on the app's background colour, in every size the Capacitor template ships.
for f in "$RES"/drawable*/splash.png; do
  dims=$(magick identify -format '%w %h' "$f")
  w=${dims% *} h=${dims#* }
  size=$(( (w < h ? w : h) * 3 / 10 ))
  rsvg-convert -w "$size" icon.svg | magick -size "${w}x${h}" xc:'#12111a' - -gravity center -composite -strip "$f"
done

# Android TV home screen banner (320 x 180 at xhdpi). Needs the Noto Sans font installed.
mkdir -p "$RES/drawable-xhdpi"
rsvg-convert -w 320 banner.svg -o "$RES/drawable-xhdpi/banner.png"

# Favicon of the host and guest pages.
cp icon.svg ../../web/public/icon.svg

# Desktop app icon (Electron; electron-builder turns it into .icns for macOS). macOS icons leave a margin
# around the rounded square (824 of 1024 px), so the logo matches the other icons in the Dock.
rsvg-convert -w 824 icon.svg | magick -size 1024x1024 xc:none - -gravity center -composite -strip ../../desktop/icon.png
# Windows: the whole square, without the macOS margin, and every size Explorer and the taskbar use.
tmp=$(mktemp -d)
for s in 16 20 24 32 40 48 64 128 256; do rsvg-convert -w $s icon.svg -o "$tmp/$s.png"; done
magick "$tmp"/{16,20,24,32,40,48,64,128,256}.png ../../desktop/icon-win.ico
rm -r "$tmp"

# Tray icon of the desktop app: the logo on Windows and Linux, a black template on macOS (menu bar).
mkdir -p ../../desktop/tray
rsvg-convert -w 16 icon.svg -o ../../desktop/tray/tray.png
rsvg-convert -w 32 icon.svg -o ../../desktop/tray/tray@2x.png
rsvg-convert -w 16 tray-template.svg -o ../../desktop/tray/trayTemplate.png
rsvg-convert -w 32 tray-template.svg -o ../../desktop/tray/trayTemplate@2x.png
