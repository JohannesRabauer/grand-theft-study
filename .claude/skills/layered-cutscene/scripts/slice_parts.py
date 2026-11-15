#!/usr/bin/env python3
"""Cut a generated sheet into separate transparent PNGs for layered-cutscene.

Works with any image generator: give it a sheet with the parts spread out on a flat background colour (or real transparency),
it keys out the background, finds each separate piece, trims it and saves one PNG per piece plus parts.json, and a numbered
contact sheet (<sheet>_contact.png, next to the sheet) to check the names against.

  python slice_parts.py SHEET OUT_DIR --names torso,head,arm_upper_l,...   # names in reading order (rows top to bottom, left to right)
  python slice_parts.py SHEET OUT_DIR                                      # part_01, part_02 ... ; look at _contact.png, then rerun with --names
  python slice_parts.py BG.png OUT_DIR --single bg_far --opaque            # a background plate: no keying, only resize/convert
  python slice_parts.py FG.png OUT_DIR --single fg_bush                    # one keyed object (foreground layer), trimmed

Options: --key auto|alpha|#rrggbb (auto: real alpha if present, else the corner colour), --tol 0..255 (key distance),
--soft N (edge feather width in colour distance), --gap N (join pieces closer than N px, for loose strands of hair), --merge N (join pieces whose boxes come within
N px: a pair of eyes), --grid COLSxROWS (one part per grid cell instead of finding pieces),
--min-area N (drop specks), --scale F (resize every output by the same factor so proportions between parts stay right),
--pixel N (pixel art: shrink by N with nearest, hard alpha), --pad N (transparent border), --order rows|cols|area.
Needs Pillow and numpy.
"""
import argparse, json, os, sys
from collections import deque

import numpy as np
from PIL import Image, ImageDraw

# where each kind of part usually rotates, as fraction of its trimmed box (x, y). Names are matched by substring.
PIVOT_HINTS = [
    ('head', (0.5, 0.92)), ('neck', (0.5, 0.9)), ('hair', (0.5, 0.9)),
    ('eye', (0.5, 0.5)), ('mouth', (0.5, 0.5)), ('brow', (0.5, 0.5)),
    ('torso', (0.5, 0.88)), ('body', (0.5, 0.88)), ('chest', (0.5, 0.88)), ('hip', (0.5, 0.3)), ('pelvis', (0.5, 0.3)),
    ('upper', (0.5, 0.08)), ('fore', (0.5, 0.06)), ('lower', (0.5, 0.06)), ('arm', (0.5, 0.08)),
    ('hand', (0.5, 0.1)), ('thigh', (0.5, 0.06)), ('shin', (0.5, 0.05)), ('leg', (0.5, 0.05)), ('calf', (0.5, 0.05)),
    ('foot', (0.3, 0.2)), ('shoe', (0.3, 0.2)), ('tail', (0.1, 0.5)),
]


def pivot_for(name):
    n = name.lower()
    for key, p in PIVOT_HINTS:
        if key in n:
            return list(p)
    return [0.5, 0.5]


def parse_hex(s):
    s = s.lstrip('#')
    return np.array([int(s[i:i + 2], 16) for i in (0, 2, 4)], dtype=np.float32)


def alpha_mask(img, key, tol, soft):
    """Returns (rgba float array, alpha 0..1)."""
    a = np.asarray(img.convert('RGBA')).astype(np.float32)
    has_alpha = (a[..., 3] < 250).mean() > 0.01
    if key == 'alpha' or (key == 'auto' and has_alpha):
        return a, a[..., 3] / 255.0
    if key == 'auto':
        h, w = a.shape[:2]
        c = max(2, min(h, w) // 50)
        corners = np.concatenate([a[:c, :c, :3].reshape(-1, 3), a[:c, -c:, :3].reshape(-1, 3), a[-c:, :c, :3].reshape(-1, 3), a[-c:, -c:, :3].reshape(-1, 3)])
        kc = np.median(corners, axis=0)
    else:
        kc = parse_hex(key)
    dist = np.sqrt(((a[..., :3] - kc) ** 2).sum(-1))
    alpha = np.clip((dist - tol) / max(1.0, soft), 0, 1)
    # despill: on soft edge pixels remove the key colour's share so no coloured fringe stays
    edge = (alpha > 0) & (alpha < 1)
    if edge.any():
        k = alpha[edge][:, None]
        a[..., :3][edge] = np.clip((a[..., :3][edge] - (1 - k) * kc) / np.maximum(k, 0.05), 0, 255)
    a[..., 3] = alpha * 255
    print(f'key colour #{int(kc[0]):02x}{int(kc[1]):02x}{int(kc[2]):02x}', file=sys.stderr)
    return a, alpha


def dilate(mask, r):
    if r <= 0:
        return mask
    out = mask.copy()
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            if dx * dx + dy * dy > r * r:
                continue
            out |= np.roll(np.roll(mask, dy, 0), dx, 1)
    return out


def components(mask):
    """Labels 4-connected pieces of a boolean mask. Returns list of (ys, xs) index arrays."""
    h, w = mask.shape
    labels = np.zeros((h, w), np.int32)
    comps = []
    ys, xs = np.nonzero(mask)
    for y0, x0 in zip(ys, xs):
        if labels[y0, x0]:
            continue
        n = len(comps) + 1
        q = deque([(y0, x0)])
        labels[y0, x0] = n
        py, px = [], []
        while q:
            y, x = q.popleft()
            py.append(y); px.append(x)
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not labels[ny, nx]:
                    labels[ny, nx] = n
                    q.append((ny, nx))
        comps.append((np.array(py), np.array(px)))
    return comps, labels


def bleed(rgba, passes=8):
    """Gives fully transparent pixels the colour of their opaque neighbours (instead of the key colour), so smooth scaling in
    the engine does not pull a pink halo into the edges."""
    rgb = rgba[..., :3].copy()
    known = rgba[..., 3] > 0
    for _ in range(passes):
        if known.all():
            break
        acc = np.zeros_like(rgb)
        cnt = np.zeros(known.shape, np.float32)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dx == 0 and dy == 0:
                    continue
                k = np.roll(np.roll(known, dy, 0), dx, 1)
                acc += np.roll(np.roll(rgb, dy, 0), dx, 1) * k[..., None]
                cnt += k
        fill = (~known) & (cnt > 0)
        rgb[fill] = acc[fill] / cnt[fill][:, None]
        known = known | fill
    out = rgba.copy()
    out[..., :3] = rgb
    return out


def finish(rgba, alpha_px, args):
    """Crops nothing; resizes and pads one RGBA array; returns a PIL image."""
    img = Image.fromarray(bleed(rgba).astype(np.uint8), 'RGBA')
    if args.pixel and args.pixel > 1:
        img = img.resize((max(1, round(img.width / args.pixel)), max(1, round(img.height / args.pixel))), Image.NEAREST)
        px = np.asarray(img).copy()
        px[..., 3] = np.where(px[..., 3] >= 128, 255, 0)
        img = Image.fromarray(px, 'RGBA')
    elif args.scale and args.scale != 1:
        img = img.resize((max(1, round(img.width * args.scale)), max(1, round(img.height * args.scale))), Image.LANCZOS)
    if args.pad:
        out = Image.new('RGBA', (img.width + 2 * args.pad, img.height + 2 * args.pad), (0, 0, 0, 0))
        out.paste(img, (args.pad, args.pad))
        img = out
    return img


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('sheet'); ap.add_argument('out')
    ap.add_argument('--names', default='')
    ap.add_argument('--single', default='')
    ap.add_argument('--opaque', action='store_true')
    ap.add_argument('--key', default='auto')
    ap.add_argument('--tol', type=float, default=48)
    ap.add_argument('--soft', type=float, default=40)
    ap.add_argument('--gap', type=int, default=4)
    ap.add_argument('--merge', type=int, default=0)
    ap.add_argument('--grid', default='')
    ap.add_argument('--min-area', type=int, default=120)
    ap.add_argument('--scale', type=float, default=1.0)
    ap.add_argument('--pixel', type=int, default=0)
    ap.add_argument('--pad', type=int, default=2)
    ap.add_argument('--order', default='rows', choices=['rows', 'cols', 'area'])
    args = ap.parse_args()

    os.makedirs(args.out, exist_ok=True)
    src = Image.open(args.sheet)
    manifest_path = os.path.join(args.out, 'parts.json')
    manifest = json.load(open(manifest_path)) if os.path.exists(manifest_path) else {}

    if args.single and args.opaque:
        img = src.convert('RGBA')
        img = finish(np.asarray(img).astype(np.float32), None, argparse.Namespace(**{**vars(args), 'pad': 0}))
        f = f'{args.single}.png'
        img.save(os.path.join(args.out, f))
        manifest[args.single] = {'file': f, 'size': [img.width, img.height], 'pivot': [0.5, 0.5]}
        json.dump(manifest, open(manifest_path, 'w'), indent=2)
        print(f'{args.single}: {img.width}x{img.height}')
        return

    rgba, alpha = alpha_mask(src, args.key, args.tol, args.soft)
    solid = alpha > 0.5

    if args.single:
        ys, xs = np.nonzero(alpha > 0.02)
        if not len(ys):
            sys.exit('nothing left after keying; try --tol lower or --key')
        crop = rgba[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        img = finish(crop, None, args)
        f = f'{args.single}.png'
        img.save(os.path.join(args.out, f))
        manifest[args.single] = {'file': f, 'size': [img.width, img.height], 'pivot': pivot_for(args.single), 'sheetBox': [int(xs.min()), int(ys.min()), int(xs.max() - xs.min() + 1), int(ys.max() - ys.min() + 1)]}
        json.dump(manifest, open(manifest_path, 'w'), indent=2)
        print(f'{args.single}: {img.width}x{img.height}')
        return

    if args.grid:
        # one part per grid cell (COLSxROWS), whatever blobs the cell holds: robust for parts made of pieces (a pair of eyes)
        cols, rows = (int(v) for v in args.grid.lower().split('x'))
        h, w = solid.shape
        labels = np.zeros((h, w), np.int32)
        boxes = []
        for r in range(rows):
            for c in range(cols):
                y0, y1, x0, x1 = r * h // rows, (r + 1) * h // rows, c * w // cols, (c + 1) * w // cols
                cell = solid[y0:y1, x0:x1]
                if cell.sum() < args.min_area:
                    continue
                n = len(boxes) + 1
                labels[y0:y1, x0:x1][cell] = n
                ys, xs = np.nonzero(cell)
                boxes.append((x0 + int(xs.min()), y0 + int(ys.min()), x0 + int(xs.max()) + 1, y0 + int(ys.max()) + 1, n))
        args.order = 'none'
    else:
        grown = dilate(solid, args.gap)
        comps, labels = components(grown)
        boxes = [[int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1, int(labels[ys[0], xs[0]]), len(ys)] for ys, xs in comps]
        # merge pieces whose boxes come within --merge px of each other (eyes, buttons, a hand holding a separate object)
        if args.merge > 0:
            changed = True
            while changed:
                changed = False
                for i in range(len(boxes)):
                    for j in range(i + 1, len(boxes)):
                        a, b = boxes[i], boxes[j]
                        m = args.merge
                        if a[0] - m < b[2] and b[0] - m < a[2] and a[1] - m < b[3] and b[1] - m < a[3]:
                            labels[labels == b[4]] = a[4]
                            boxes[i] = [min(a[0], b[0]), min(a[1], b[1]), max(a[2], b[2]), max(a[3], b[3]), a[4], a[5] + b[5]]
                            del boxes[j]
                            changed = True
                            break
                    if changed:
                        break
        boxes = [tuple(b[:5]) for b in boxes if b[5] >= args.min_area]
    if not boxes:
        sys.exit('no parts found; check --key / --tol, or the sheet background is not flat')

    if args.order == 'area':
        boxes.sort(key=lambda b: -(b[2] - b[0]) * (b[3] - b[1]))
    elif args.order in ('rows', 'cols'):
        # reading order: a new row starts when a piece's top lies below the bottom of every piece in the current row
        lo, hi, minor = (1, 3, 0) if args.order == 'rows' else (0, 2, 1)
        boxes.sort(key=lambda b: b[lo])
        lines, cur, cur_end = [], [], None
        for b in boxes:
            if cur and b[lo] >= cur_end:
                lines.append(cur); cur = []
            cur.append(b)
            cur_end = b[hi] if len(cur) == 1 else max(cur_end, b[hi])
        if cur:
            lines.append(cur)
        boxes = [b for line in lines for b in sorted(line, key=lambda b: b[minor])]

    names = [n.strip() for n in args.names.split(',') if n.strip()]
    if names and len(names) != len(boxes):
        print(f'warning: {len(names)} names for {len(boxes)} pieces; extra pieces get part_NN names', file=sys.stderr)

    contact = src.convert('RGB').copy()
    draw = ImageDraw.Draw(contact)
    for i, (x0, y0, x1, y1, lab) in enumerate(boxes):
        name = names[i] if i < len(names) else f'part_{i + 1:02d}'
        region = labels[y0:y1, x0:x1] == lab
        crop = rgba[y0:y1, x0:x1].copy()
        if not args.grid:
            region = dilate(region, args.gap)
        crop[..., 3] = np.where(region, crop[..., 3], 0)  # only this piece, not a neighbour poking into the box
        ys, xs = np.nonzero(crop[..., 3] > 5)
        crop = crop[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        img = finish(crop, None, args)
        f = f'{name}.png'
        img.save(os.path.join(args.out, f))
        manifest[name] = {'file': f, 'size': [img.width, img.height], 'pivot': pivot_for(name), 'sheetBox': [x0, y0, x1 - x0, y1 - y0]}
        draw.rectangle([x0, y0, x1, y1], outline=(255, 40, 40), width=3)
        draw.text((x0 + 4, y0 + 4), f'{i + 1} {name}', fill=(255, 255, 0))
        print(f'{i + 1:2d} {name}: {img.width}x{img.height} at {x0},{y0}')
    contact_path = os.path.splitext(args.sheet)[0] + '_contact.png'  # next to the raw sheet, not in the shipped folder
    contact.save(contact_path)
    json.dump(manifest, open(manifest_path, 'w'), indent=2)
    print(f'{len(boxes)} parts -> {args.out} (check {contact_path}; pivots in parts.json are guesses from the names)')


if __name__ == '__main__':
    main()
