#!/usr/bin/env python3
"""Procedural provider example: draws the demo cutscene's raw images with Pillow, in the same shape an image generator would
deliver them (background plates + one character parts sheet on a flat magenta background). Then slice_parts.py cuts the sheet.

  python make_demo_art.py RAW_DIR
"""
import math, os, random, sys
from PIL import Image, ImageDraw, ImageFilter

SS = 2  # supersampling: draw at 2x, shrink with LANCZOS for clean edges
KEY = (255, 0, 255)
OUT = (34, 30, 44)


def canvas(w, h, bg=(0, 0, 0, 0)):
    img = Image.new('RGBA', (w * SS, h * SS), bg)
    return img, ImageDraw.Draw(img)


def done(img):
    return img.resize((img.width // SS, img.height // SS), Image.LANCZOS)


def S(*v):
    return [x * SS for x in v]


def mix(a, b, k):
    return tuple(int(a[i] + (b[i] - a[i]) * k) for i in range(len(a)))


def vgrad(w, h, stops):
    img = Image.new('RGBA', (w * SS, h * SS))
    d = ImageDraw.Draw(img)
    for y in range(h * SS):
        k = y / (h * SS - 1)
        for i in range(len(stops) - 1):
            k0, c0 = stops[i]; k1, c1 = stops[i + 1]
            if k0 <= k <= k1:
                d.line([0, y, w * SS, y], fill=mix(c0, c1, (k - k0) / (k1 - k0)) + (255,))
                break
    return img


def sky(w, h):
    img = vgrad(w, h, [(0, (38, 44, 92)), (0.45, (122, 84, 128)), (0.75, (238, 140, 98)), (1, (255, 200, 130))])
    d = ImageDraw.Draw(img)
    rnd = random.Random(3)
    for _ in range(70):
        x, y = rnd.random() * w, rnd.random() * h * 0.35
        r = rnd.choice([0.8, 1, 1.3])
        d.ellipse(S(x - r, y - r, x + r, y + r), fill=(255, 240, 220, 200))
    # sun with glow
    glow = Image.new('RGBA', img.size, (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    cx, cy = w * 0.68, h * 0.72
    gd.ellipse(S(cx - 120, cy - 120, cx + 120, cy + 120), fill=(255, 210, 140, 120))
    glow = glow.filter(ImageFilter.GaussianBlur(40 * SS))
    img.alpha_composite(glow)
    d.ellipse(S(cx - 46, cy - 46, cx + 46, cy + 46), fill=(255, 236, 190, 255))
    # soft clouds
    cl = Image.new('RGBA', img.size, (0, 0, 0, 0))
    cd = ImageDraw.Draw(cl)
    for i in range(7):
        x, y = rnd.random() * w, h * (0.25 + rnd.random() * 0.3)
        for j in range(5):
            r = 30 + rnd.random() * 40
            cd.ellipse(S(x + j * 40 - r, y - r * 0.4, x + j * 40 + r, y + r * 0.4), fill=(255, 190, 170, 90))
    img.alpha_composite(cl.filter(ImageFilter.GaussianBlur(10 * SS)))
    return done(img).convert('RGB')


def town(w, h):
    img, d = canvas(w, h)
    rnd = random.Random(7)
    base = h
    for row, (col, top_min, top_max, lit) in enumerate([((92, 70, 110), 0.15, 0.55, 0.25), ((60, 48, 84), 0.35, 0.8, 0.4)]):
        x = -20
        while x < w:
            bw = 70 + rnd.random() * 90
            top = h * (top_min + rnd.random() * (top_max - top_min))
            d.rectangle(S(x, top, x + bw, base), fill=col + (255,))
            if rnd.random() < 0.6:
                d.polygon(S(x - 6, top, x + bw / 2, top - 34 - rnd.random() * 20, x + bw + 6, top), fill=col + (255,))
            for wy in range(int(top + 16), int(base - 20), 26):
                for wx in range(int(x + 12), int(x + bw - 18), 22):
                    if rnd.random() < lit:
                        d.rectangle(S(wx, wy, wx + 10, wy + 14), fill=(255, 214, 140, 255))
            x += bw + 4 + rnd.random() * 12
    return done(img)


def street(w, h):
    img, d = canvas(w, h)
    d.rectangle(S(0, 0, w, 26), fill=(150, 128, 140, 255))  # far sidewalk
    d.rectangle(S(0, 26, w, 32), fill=(110, 92, 110, 255))  # kerb
    road = vgrad(w, h - 32, [(0, (72, 62, 86)), (1, (44, 38, 56))])
    img.paste(road, (0, 32 * SS))
    for x in range(-40, w, 140):
        d.polygon(S(x, 110, x + 70, 110, x + 80, 118, x + 6, 118), fill=(230, 210, 170, 255))
    # lamp posts
    for x in range(120, w, 420):
        d.rectangle(S(x - 4, -200, x + 4, 22), fill=(40, 36, 52, 255))
    return done(img)


def bush(w, h):
    img, d = canvas(w, h)
    rnd = random.Random(11)
    for i in range(26):
        r = 26 + rnd.random() * 34
        x = r + 10 + rnd.random() * (w - 2 * r - 20)
        y = max(r + 10, h * 0.35 + rnd.random() * h * 0.6)
        c = mix((30, 60, 52), (70, 110, 70), rnd.random())
        d.ellipse(S(x - r, y - r, x + r, y + r), fill=c + (255,))
    for i in range(30):
        x = 40 + rnd.random() * (w - 80)
        y = h * 0.3 + rnd.random() * h * 0.4
        r = 6 + rnd.random() * 10
        d.ellipse(S(x - r, y - r, x + r, y + r), fill=(130, 160, 90, 255))
    return done(img.filter(ImageFilter.GaussianBlur(1.2 * SS)))


# ---------- character parts, laid out on a magenta sheet (like an image generator's "parts sheet")
SKIN, SKIN_D = (246, 200, 168), (214, 160, 132)
JACKET, JACKET_D, JACKET_L = (58, 132, 196), (40, 96, 156), (110, 176, 228)
PANTS, PANTS_D = (60, 58, 80), (42, 40, 58)
HAIR, HAIR_L = (92, 56, 40), (140, 90, 60)
SHOE = (230, 90, 70)


def rr(d, box, r, fill, outline=OUT, width=3):
    d.rounded_rectangle(S(*box), radius=r * SS, fill=fill, outline=outline, width=width * SS)


def part_torso(d, x, y):
    w, h = 96, 124
    d.polygon(S(x + 8, y + 6, x + w - 8, y + 6, x + w - 2, y + h, x + 2, y + h), fill=OUT)
    d.polygon(S(x + 11, y + 9, x + w - 11, y + 9, x + w - 5, y + h - 3, x + 5, y + h - 3), fill=JACKET)
    d.polygon(S(x + w / 2 + 6, y + 9, x + w - 11, y + 9, x + w - 5, y + h - 3, x + w / 2 + 10, y + h - 3), fill=JACKET_D)
    d.rectangle(S(x + w / 2 - 2, y + 14, x + w / 2 + 2, y + h - 6), fill=(230, 230, 236))  # zip
    d.polygon(S(x + 30, y + 6, x + w / 2, y + 22, x + w - 30, y + 6), fill=SKIN_D)  # neck opening
    d.rectangle(S(x + 5, y + h - 16, x + w - 5, y + h - 4), fill=JACKET_D)  # hem
    d.line(S(x + 18, y + 20, x + 22, y + 70), fill=JACKET_L, width=4 * SS)


def part_head(d, x, y):
    w, h = 104, 112
    d.ellipse(S(x - 6, y + 44, x + 12, y + 66), fill=SKIN, outline=OUT, width=3 * SS)  # ears
    d.ellipse(S(x + w - 12, y + 44, x + w + 6, y + 66), fill=SKIN, outline=OUT, width=3 * SS)
    d.ellipse(S(x, y + 10, x + w, y + h), fill=SKIN, outline=OUT, width=3 * SS)
    d.chord(S(x + 50, y + 10, x + w, y + h), -60, 80, fill=SKIN_D)
    d.ellipse(S(x + 14, y + 74, x + 30, y + 84), fill=(240, 150, 140))  # cheeks
    d.ellipse(S(x + 74, y + 74, x + 90, y + 84), fill=(240, 150, 140))
    d.chord(S(x - 4, y - 4, x + w + 4, y + 66), 180, 360, fill=HAIR, outline=OUT, width=3 * SS)  # hair cap
    d.polygon(S(x + 10, y + 30, x + 34, y + 42, x + 46, y + 28, x + 66, y + 44, x + 80, y + 28, x + 98, y + 38, x + 96, y + 26, x + 8, y + 26), fill=HAIR)
    d.arc(S(x + 14, y + 4, x + 60, y + 40), 200, 280, fill=HAIR_L, width=4 * SS)


def part_eyes(d, x, y, closed):
    for ex in (x + 6, x + 38):
        if closed:
            d.arc(S(ex - 2, y + 2, ex + 16, y + 16), 20, 160, fill=OUT, width=3 * SS)
        else:
            d.ellipse(S(ex, y, ex + 13, y + 18), fill=OUT)
            d.ellipse(S(ex + 3, y + 3, ex + 7, y + 7), fill=(255, 255, 255))


def part_mouth(d, x, y, kind):
    if kind == 'closed':
        d.arc(S(x, y - 6, x + 22, y + 8), 20, 160, fill=OUT, width=3 * SS)
    elif kind == 'open':
        d.chord(S(x, y - 4, x + 22, y + 14), 0, 180, fill=(140, 50, 60), outline=OUT, width=2 * SS)
    else:
        d.ellipse(S(x + 5, y - 2, x + 17, y + 12), fill=(140, 50, 60), outline=OUT, width=2 * SS)


def part_arm_upper(d, x, y, dark):
    rr(d, (x, y, x + 30, y + 74), 13, JACKET_D if dark else JACKET)


def part_arm_fore(d, x, y, dark):
    rr(d, (x, y, x + 26, y + 64), 11, JACKET_D if dark else JACKET)
    d.rectangle(S(x + 3, y + 52, x + 23, y + 60), fill=JACKET_D if not dark else (30, 76, 130))


def part_hand(d, x, y, dark):
    c = SKIN_D if dark else SKIN
    d.ellipse(S(x, y, x + 28, y + 30), fill=c, outline=OUT, width=3 * SS)
    d.ellipse(S(x + 18, y + 4, x + 32, y + 18), fill=c, outline=OUT, width=3 * SS)  # thumb


def part_thigh(d, x, y, dark):
    rr(d, (x, y, x + 36, y + 76), 12, PANTS_D if dark else PANTS)


def part_shin(d, x, y, dark):
    rr(d, (x + 2, y, x + 32, y + 66), 11, PANTS_D if dark else PANTS)
    rr(d, (x - 2, y + 56, x + 46, y + 80), 10, mix(SHOE, (0, 0, 0), 0.25) if dark else SHOE)
    d.rectangle(S(x, y + 72, x + 44, y + 77), fill=(240, 240, 240))


def sheet():
    w, h = 640, 440
    img, d = canvas(w, h, KEY + (255,))
    # reading order (rows top to bottom, left to right) = the names passed to slice_parts.py
    part_torso(d, 30, 30); part_head(d, 170, 26)
    part_arm_upper(d, 330, 30, False); part_arm_upper(d, 400, 30, True)
    part_arm_fore(d, 470, 30, False); part_arm_fore(d, 540, 30, True)
    part_thigh(d, 30, 200, False); part_thigh(d, 110, 200, True)
    part_shin(d, 190, 200, False); part_shin(d, 290, 200, True)
    part_hand(d, 390, 200, False); part_hand(d, 460, 200, True)
    part_eyes(d, 30, 380, False); part_eyes(d, 140, 380, True)
    part_mouth(d, 250, 386, 'closed'); part_mouth(d, 320, 380, 'open'); part_mouth(d, 390, 380, 'o')
    # no LANCZOS here: soft magenta edges are what generators produce too, the slicer handles them
    return done(img).convert('RGB')


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else '.'
    os.makedirs(out, exist_ok=True)
    sky(1240, 700).save(os.path.join(out, 'bg_sky.png'))
    town(1400, 320).save(os.path.join(out, 'bg_town.png'))
    street(1500, 170).save(os.path.join(out, 'bg_street.png'))
    bush(460, 260).save(os.path.join(out, 'fg_bush.png'))
    sheet().save(os.path.join(out, 'hero_sheet.png'))
    print('raw demo art ->', out)
