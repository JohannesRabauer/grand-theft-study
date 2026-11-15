#!/usr/bin/env python3
"""Turns the sliced PNGs of a cutscene into small WebP files for shipping, and points scene.json at them.

  python optimize_assets.py SLICED_DIR OUT_DIR --scene OUT_DIR/scene.json [--quality 88] [--max-plate 1600] [--lossless]

For every asset in scene.json: reads SLICED_DIR/<its png>, shrinks it when wider than --max-plate (only plates; parts keep
their size), writes OUT_DIR/<asset key>.webp (alpha kept) and rewrites the "assets" map to the .webp names. The PNGs stay in
SLICED_DIR (a working folder that is not shipped). Prints the before/after size. Needs Pillow with WebP support.
Pass --keep-scale to leave sizes alone; if you shrink an image, scale/`at` values in scene.json refer to the original size,
so shrinking is only done when --max-plate is given, and then the layer scale is multiplied to compensate.
"""
import argparse, json, os
from pathlib import Path
from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument("sliced"); ap.add_argument("out")
ap.add_argument("--scene", required=True)
ap.add_argument("--quality", type=int, default=88)
ap.add_argument("--lossless", action="store_true")
ap.add_argument("--max-plate", type=int, default=0, help="shrink plates (layers with asset) wider than this many px; layer scale is compensated")
a = ap.parse_args()

scene_path = Path(a.scene)
scene = json.loads(scene_path.read_text(encoding="utf-8"))
sliced, out = Path(a.sliced), Path(a.out)
out.mkdir(parents=True, exist_ok=True)
parts = json.loads((sliced / "parts.json").read_text(encoding="utf-8")) if (sliced / "parts.json").exists() else {}
plate_assets = {l["asset"]: l for l in scene.get("layers", []) if l.get("asset")}
before = after = 0
for key, rel in list(scene["assets"].items()):
    src = sliced / (Path(rel).stem + ".png") if not (sliced / rel).exists() else sliced / rel
    if not src.exists():
        print(f"missing {src}, kept as is")
        continue
    img = Image.open(src).convert("RGBA")
    before += src.stat().st_size
    if a.max_plate and key in plate_assets and img.width > a.max_plate:
        f = a.max_plate / img.width
        img = img.resize((a.max_plate, round(img.height * f)), Image.LANCZOS)
        layer = plate_assets[key]
        layer["scale"] = round(layer.get("scale", 1) / f, 4)
    dst = out / f"{key}.webp"
    img.save(dst, "WEBP", quality=a.quality, lossless=a.lossless, method=6)
    after += dst.stat().st_size
    scene["assets"][key] = f"{key}.webp"
scene_path.write_text(json.dumps(scene, indent=1), encoding="utf-8")
print(f"{len(scene['assets'])} assets: {before // 1024} KB png -> {after // 1024} KB webp")
