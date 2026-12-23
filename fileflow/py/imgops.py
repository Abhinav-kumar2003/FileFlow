#!/usr/bin/env python3
"""FileFlow image helpers — uniform-background removal (numpy flood fill) + ICO export."""
import argparse
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

def out(obj):
    print(json.dumps(obj))
    sys.stdout.flush()

def fail(msg):
    out({"ok": False, "error": msg})
    sys.exit(0)

def cmd_removebg(args):
    img = Image.open(args.input)
    img = img.convert("RGBA")
    arr = np.array(img).astype(np.int16)
    h, w = arr.shape[:2]
    if h * w > 40_000_000:
        fail("Image is too large for background removal (limit ~40 MP).")

    tol = max(2, int(args.tolerance or 26)) * 2.2  # scaled tolerance

    rgb = arr[:, :, :3].astype(np.float32)

    if args.mode == "white":
        bg = np.array([255, 255, 255], dtype=np.float32)
        seeds_mask = rgb.sum(axis=2) >= (255 * 3 - tol)
    elif args.mode == "black":
        bg = np.array([0, 0, 0], dtype=np.float32)
        seeds_mask = rgb.sum(axis=2) <= tol
    else:
        # sample border pixels, take the median color as background
        border = np.concatenate([
            rgb[0, :, :], rgb[-1, :, :], rgb[:, 0, :], rgb[:, -1, :]
        ])
        bg = np.median(border, axis=0)
        dist_border = np.abs(rgb - bg).sum(axis=2)
        # flood-fill from edges so same-colored objects inside are kept
        seeds_mask = dist_border <= tol

    # BFS flood fill from all edge seed pixels
    dist = np.abs(rgb - bg).sum(axis=2)
    visited = np.zeros((h, w), dtype=bool)
    if args.mode == "edges":
        from collections import deque
        dq = deque()
        for x in range(w):
            for y in (0, h - 1):
                if seeds_mask[y, x] and not visited[y, x]:
                    visited[y, x] = True
                    dq.append((y, x))
        for y in range(h):
            for x in (0, w - 1):
                if seeds_mask[y, x] and not visited[y, x]:
                    visited[y, x] = True
                    dq.append((y, x))
        while dq:
            y, x = dq.popleft()
            for ny, nx in ((y-1, x), (y+1, x), (y, x-1), (y, x+1)):
                if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and dist[ny, nx] <= tol:
                    visited[ny, nx] = True
                    dq.append((ny, nx))
        mask = visited
    else:
        mask = seeds_mask

    # soften edges: pixels within half tolerance of bg get partial alpha
    alpha = arr[:, :, 3].copy()
    partial = (~mask) & (dist <= tol * 1.8)
    alpha[mask] = 0
    alpha[partial] = (alpha[partial] * ((dist[partial] - tol) / (tol * 0.8)).clip(0, 1)).astype(np.uint8)

    result = arr.copy()
    result[:, :, 3] = alpha
    out_img = Image.fromarray(result.astype(np.uint8), "RGBA")
    if args.output.lower().endswith((".jpg", ".jpeg", ".bmp")):
        fail("Background removal needs a transparent format (PNG or WebP).")
    out_img.save(args.output)
    removed_pct = round(mask.mean() * 100, 1)
    out({"ok": True, "output": args.output, "removedPercent": removed_pct})

def cmd_toico(args):
    img = Image.open(args.input).convert("RGBA")
    sizes = [16, 32, 48, 64, 128, 256]
    if args.sizes:
        sizes = sorted({min(max(int(s), 16), 256) for s in args.sizes.split(",") if s.strip().isdigit()})
    img.save(args.output, format="ICO", sizes=[(s, s) for s in sizes])
    out({"ok": True, "output": args.output, "sizes": sizes})

def cmd_topng(args):
    img = Image.open(args.input)
    img.load()
    img.save(args.output, format="PNG")
    out({"ok": True, "output": args.output, "size": list(img.size)})

def main():
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("topng")
    s.add_argument("input"); s.add_argument("output")
    s.set_defaults(fn=cmd_topng)
    s = sub.add_parser("removebg")
    s.add_argument("input"); s.add_argument("output")
    s.add_argument("--mode", default="edges"); s.add_argument("--tolerance", default="26")
    s.set_defaults(fn=cmd_removebg)
    s = sub.add_parser("toico")
    s.add_argument("input"); s.add_argument("output")
    s.add_argument("--sizes", default="")
    s.set_defaults(fn=cmd_toico)
    args = p.parse_args()
    try:
        args.fn(args)
    except Exception as e:
        fail(f"Image processing error: {e}")

if __name__ == "__main__":
    main()
