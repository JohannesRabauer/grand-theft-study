#!/usr/bin/env python3
"""Downloads the full-size PNG behind a ChatGPT image share link.

  python fetch_shared_image.py <share-url> <output .png path>
  python fetch_shared_image.py https://chatgpt.com/s/m_abc123 art-src/hero_sheet.png

The public share page lists several versions of the image (PNG original, JPEG/WebP previews). This picks the PNG with the
largest size, checks it really is a PNG, reports size and whether it has transparency, and writes it (overwrites an existing
file). Standard library only. Exit code 1 when nothing could be saved.
"""
import argparse, re, struct, sys, urllib.request
from pathlib import Path

UA = {"User-Agent": "Mozilla/5.0"}


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return r.read()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("share_url")
    ap.add_argument("out")
    args = ap.parse_args()
    if not re.fullmatch(r"https://chatgpt\.com/s/[\w-]+", args.share_url):
        sys.exit("share url must look like https://chatgpt.com/s/m_...")
    page = get(args.share_url).decode("utf-8", "replace")
    urls = sorted(set(re.findall(r"https://chatgpt\.com/backend-api/estuary/public_content/[^\"' \\<>]+", page)))
    if not urls:
        sys.exit("no image links on the share page (is the link still active?)")
    best = None
    for u in urls:
        try:
            data = get(u)
        except Exception as e:
            print(f"skip {u[:60]}...: {e}")
            continue
        if data[:8] == b"\x89PNG\r\n\x1a\n" and (best is None or len(data) > len(best)):
            best = data
    if best is None:
        sys.exit("none of the linked images is a PNG")
    w, h = struct.unpack(">II", best[16:24])
    alpha = best[25] in (4, 6)
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(best)
    print(f"saved {out} ({w}x{h}, {len(best)} bytes, {'with' if alpha else 'WITHOUT'} transparency)")


if __name__ == "__main__":
    main()
