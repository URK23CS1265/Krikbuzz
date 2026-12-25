#!/usr/bin/env bash
# Renders and grades every picture the site uses into web/public/art. About 10 minutes on a GTX 1650.
# Usage: PY=path/to/python OUT=folder/for/renders bash art/build.sh [grade]   ("grade" skips the rendering)
set -e
cd "$(dirname "$0")/.."
mkdir -p "$OUT" web/public/art
if [ "$1" != grade ]; then
  for shot in wide:2560 tall:1080; do
    "$PY" art/scene.py --shot "${shot%:*}" --width "${shot#*:}" --samples 90 --file "$OUT/${shot%:*}.exr"
    "$PY" art/scene.py --shot "${shot%:*}" --width "${shot#*:}" --samples 90 --out --file "$OUT/${shot%:*}-out.exr"
  done
  "$PY" art/scene.py --shot ball --spin 24 --width 300 --samples 40 --file "$OUT/spin%02d.exr"
fi
for f in wide wide-out tall tall-out; do
  "$PY" art/grade.py "$OUT/$f.exr" "web/public/art/$f.webp" --exposure 0.1 --glow 1.7 --haze 0.35 --quality 80
done
for i in $(seq -w 0 23); do "$PY" art/grade.py "$OUT/spin$i.exr" "$OUT/spin$i.png" --glow 0 --alpha; done
"$PY" - "$OUT" <<'PYEOF'
import sys
from PIL import Image
sheet = Image.new("RGBA", (6 * 300, 4 * 300))
for i in range(24):
    sheet.paste(Image.open(f"{sys.argv[1]}/spin{i:02d}.png"), (i % 6 * 300, i // 6 * 300))
sheet.save("web/public/art/ball.webp", quality=84, method=6)
PYEOF
ls -la web/public/art
