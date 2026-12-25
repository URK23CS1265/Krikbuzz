"""Turn a render into finished artwork: lens glow, film-like contrast and a cool night grade.

python art/grade.py in.exr out.webp [--exposure 1.0] [--glow 1.0] [--alpha]
"""
import argparse
import bpy, cv2
import numpy as np
from PIL import Image

p = argparse.ArgumentParser()
p.add_argument("src"), p.add_argument("dst")
p.add_argument("--exposure", type=float, default=1.0)
p.add_argument("--glow", type=float, default=1.0)
p.add_argument("--haze", type=float, default=0.0)
p.add_argument("--alpha", action="store_true")
p.add_argument("--quality", type=int, default=86)
a = p.parse_args()

im = bpy.data.images.load(a.src)
w, h = im.size
px = np.empty(w * h * 4, np.float32)
im.pixels.foreach_get(px)
px = px.reshape(h, w, 4)[::-1].copy()
rgb, alpha = px[..., :3] * a.exposure, px[..., 3]

if a.glow:
    hot = np.clip(rgb - 1.1, 0, 60)
    for size, amount in ((.004, .22), (.016, .13), (.05, .075), (.13, .045)):
        rgb = rgb + cv2.GaussianBlur(hot, (0, 0), w * size) * amount * a.glow * np.array([.8, .92, 1.12], np.float32)

if a.haze:  # night air: far, bright areas bleed a cool veil
    veil = cv2.GaussianBlur(np.clip(rgb, 0, 3), (0, 0), w * .06)
    rgb = rgb * (1 - .25 * a.haze) + veil * np.array([.5, .72, 1.15], np.float32) * .42 * a.haze

x = rgb * .72
x = np.clip((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0, 1)  # filmic curve
x = np.where(x <= .0031308, x * 12.92, 1.055 * np.power(np.maximum(x, 1e-6), 1 / 2.4) - .055)
lum = x.mean(-1, keepdims=True)
x = np.clip(lum + (x - lum) * 1.08 + (1 - lum) ** 3 * np.array([-.008, .002, .022]), 0, 1)
x = np.clip(x + np.random.default_rng(1).normal(0, .006, (h, w, 1)), 0, 1)
out = (x * 255 + .5).astype(np.uint8)
if a.alpha:
    out = np.dstack([out, (np.clip(alpha, 0, 1) * 255 + .5).astype(np.uint8)])
Image.fromarray(out).save(a.dst, quality=a.quality, method=6)
print(a.dst, w, h)
