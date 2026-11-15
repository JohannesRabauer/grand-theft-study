#!/usr/bin/env python3
"""Shrinks a reference image and prints the constants that scripts/js/attach_image.js needs.

  python make_inline_ref.py <image> [--max 768] [--quality 82]

Output: one line `const B64 = "..."; const NAME = "..."; const MIME = "image/jpeg";` to paste in front of attach_image.js.
Needs Pillow. Prints the size on stderr; aim for <= 80 KB.
"""
import argparse, base64, io, sys
from pathlib import Path
from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument("image")
ap.add_argument("--max", type=int, default=768)
ap.add_argument("--quality", type=int, default=82)
a = ap.parse_args()
img = Image.open(a.image).convert("RGB")
img.thumbnail((a.max, a.max), Image.LANCZOS)
buf = io.BytesIO()
img.save(buf, "JPEG", quality=a.quality, optimize=True)
print('const B64 = "%s"; const NAME = "%s.jpg"; const MIME = "image/jpeg";' % (base64.b64encode(buf.getvalue()).decode(), Path(a.image).stem))
print("%dx%d, %d KB" % (img.width, img.height, len(buf.getvalue()) // 1024), file=sys.stderr)
