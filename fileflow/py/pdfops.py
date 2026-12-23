#!/usr/bin/env python3
"""FileFlow PDF operations — real processing via PyMuPDF + pypdf.

Each command prints a JSON line: {"ok": true, ...} or {"ok": false, "error": "..."}
Output files are written to paths provided by the caller (Node side).
"""
import argparse
import io
import json
import math
import os
import re
import sys
from pathlib import Path

import fitz  # PyMuPDF


def out(obj):
    print(json.dumps(obj))
    sys.stdout.flush()


def fail(msg):
    out({"ok": False, "error": msg})
    sys.exit(0)


def parse_pages(spec, total):
    """Parse '1-3, 5, 8-10' (1-based) into sorted unique 0-based indices."""
    if not spec or not str(spec).strip():
        return list(range(total))
    spec = str(spec)
    pages = []
    for part in spec.split(","):
        part = part.strip()
        if not part:
            continue
        m = re.match(r"^(\d+)\s*-\s*(\d+)$", part)
        if m:
            a, b = int(m.group(1)), int(m.group(2))
            if a > b:
                a, b = b, a
            pages.extend(range(a - 1, b))
        elif re.match(r"^\d+$", part):
            pages.append(int(part) - 1)
        else:
            raise ValueError(f"Invalid page spec: {part!r}")
    pages = [p for p in pages if 0 <= p < total]
    if not pages:
        raise ValueError("No valid pages in selection")
    return pages


def open_doc(path, password=None):
    doc = fitz.open(path)
    if doc.needs_pass:
        ok = doc.authenticate(password or "")
        if not ok:
            fail("This PDF is password protected — supply the correct password to continue.")
    return doc


# ---------------------------------------------------------------- info

def cmd_info(args):
    doc = open_doc(args.input, args.password)
    meta = doc.metadata or {}
    out({
        "ok": True,
        "pages": doc.page_count,
        "encrypted": bool(doc.needs_pass),
        "metadata": {k: v for k, v in meta.items() if v},
        "page_sizes": [{"w": round(p.rect.width), "h": round(p.rect.height)} for p in doc][:5],
    })


# ---------------------------------------------------------------- merge

def cmd_merge(args):
    if len(args.inputs) < 2:
        fail("Merge needs at least two PDFs.")
    merged = fitz.open()
    total_pages = 0
    for p in args.inputs:
        src = fitz.open(p)
        if src.needs_pass and not src.authenticate(""):
            fail("One of the PDFs is password protected.")
        merged.insert_pdf(src)
        total_pages += src.page_count
        src.close()
    merged.set_metadata({"producer": "FileFlow", "creator": "FileFlow"})
    merged.save(args.output, garbage=4, deflate=True)
    out({"ok": True, "output": args.output, "pages": total_pages})


# ---------------------------------------------------------------- split

def cmd_split(args):
    doc = open_doc(args.input, args.password)
    n = doc.page_count
    outdir = Path(args.outdir)
    outdir.mkdir(parents=True, exist_ok=True)
    base = Path(args.input).stem

    groups = []
    if args.mode == "every":
        groups = [[i] for i in range(n)]
    elif args.mode == "half":
        mid = math.ceil(n / 2)
        groups = [list(range(0, mid)), list(range(mid, n))]
    else:  # ranges
        spec = args.ranges or ""
        parts = [p.strip() for p in spec.split(",") if p.strip()]
        if not parts:
            fail("Provide ranges like “1-3, 5, 8-10”.")
        for part in parts:
            m = re.match(r"^(\d+)\s*-\s*(\d+)$", part)
            if m:
                a, b = int(m.group(1)), int(m.group(2))
                if a > b:
                    a, b = b, a
                groups.append(list(range(a - 1, b)))
            elif re.match(r"^\d+$", part):
                groups.append([int(part) - 1])
            else:
                fail(f"Invalid range: {part!r}")
        groups = [g for g in groups if g and g[0] < n]

    files = []
    for idx, group in enumerate(groups, 1):
        sub = fitz.open()
        sub.insert_pdf(doc, from_page=group[0], to_page=group[-1])
        name = f"{base}-p{group[0]+1}" if len(group) == 1 else f"{base}-p{group[0]+1}-{group[-1]+1}"
        path = str(outdir / f"{name}.pdf")
        sub.save(path, garbage=4, deflate=True)
        sub.close()
        files.append(path)
    out({"ok": True, "files": files, "pages": n})


# ---------------------------------------------------------------- page ops

def cmd_extract(args):
    doc = open_doc(args.input, args.password)
    pages = parse_pages(args.pages, doc.page_count)
    sub = fitz.open()
    for p in pages:
        sub.insert_pdf(doc, from_page=p, to_page=p)
    sub.save(args.output, garbage=4, deflate=True)
    out({"ok": True, "output": args.output, "pages": len(pages)})


def cmd_remove(args):
    doc = open_doc(args.input, args.password)
    pages = parse_pages(args.pages, doc.page_count)
    if len(pages) >= doc.page_count:
        fail("You can't delete every page of a PDF.")
    doc.delete_pages(pages)
    doc.save(args.output, garbage=4, deflate=True)
    out({"ok": True, "output": args.output, "pages": doc.page_count})


def cmd_rotate(args):
    doc = open_doc(args.input, args.password)
    pages = parse_pages(args.pages, doc.page_count)
    for p in pages:
        page = doc[p]
        page.set_rotation((page.rotation + args.rotation) % 360)
    doc.save(args.output, garbage=4, deflate=True)
    out({"ok": True, "output": args.output, "pages": len(pages)})


def cmd_organize(args):
    doc = open_doc(args.input, args.password)
    n = doc.page_count
    if args.order and args.order.strip():
        order = parse_pages(args.order, n)
    else:
        order = list(range(n))
    delete = set(parse_pages(args.delete, n)) if (args.delete or "").strip() else set()
    keep = [p for p in order if p not in delete]
    if not keep:
        fail("The resulting document would have no pages.")
    rotation = int(args.rotate or 0)
    src = fitz.open(args.input)
    if src.needs_pass and not src.authenticate(args.password or ""):
        fail("This PDF is password protected.")
    new = fitz.open()
    for p in keep:
        new.insert_pdf(src, from_page=p, to_page=p)
    if rotation:
        for page in new:
            page.set_rotation((page.rotation + rotation) % 360)
    new.save(args.output, garbage=4, deflate=True)
    out({"ok": True, "output": args.output, "pages": new.page_count})


# ---------------------------------------------------------------- page numbers

def cmd_pagenumbers(args):
    doc = open_doc(args.input, args.password)
    total = doc.page_count
    start_at = max(0, int(args.startAt or 1) - 1)
    first = int(args.firstNumber or 1)
    size = args.fontSize or 11
    pos = args.position or "bottom-center"
    fmt = args.format or "n"
    shown_total = total - start_at

    for i in range(start_at, total):
        page = doc[i]
        label_num = first + (i - start_at)
        if fmt == "n":
            label = str(label_num)
        elif fmt == "n/total":
            label = f"{label_num} / {shown_total}"
        elif fmt == "page-n":
            label = f"Page {label_num}"
        elif fmt == "page-n-of-total":
            label = f"Page {label_num} of {shown_total}"
        else:
            label = str(label_num)
        w, h = page.rect.width, page.rect.height
        margin = 28
        if pos.endswith("center"):
            x = w / 2 - size * len(label) * 0.28
        elif pos.endswith("right"):
            x = w - margin - size * len(label) * 0.55
        else:
            x = margin
        y = h - margin if pos.startswith("bottom") else margin + size
        page.insert_text((x, y), label, fontsize=size, fontname="helv", color=(0.35, 0.3, 0.3))
    doc.save(args.output, garbage=4, deflate=True)
    out({"ok": True, "output": args.output})


# ---------------------------------------------------------------- compress

def _recompress_images(doc, quality, max_dpi):
    """Re-encode embedded images as JPEG at reduced resolution. Returns count."""
    count = 0
    seen = set()
    for page in doc:
        for info in page.get_images(full=True):
            xref = info[0]
            if xref in seen:
                continue
            seen.add(xref)
            try:
                pix = fitz.Pixmap(doc, xref)
                if pix.width * pix.height > 40_000_000:
                    continue
                if pix.colorspace and pix.colorspace.n > 3:
                    pix = fitz.Pixmap(fitz.csRGB, pix)
                # downsample if dpi equivalent is very high
                scale = 1.0
                if max_dpi:
                    # assume ~72pt units: rendered dpi at scale 1 = 72
                    eff_dpi = 72 * pix.width / max(page.rect.width, 1) if False else None
                # simple heuristic: big images get downscaled
                if pix.width > 1600 or pix.height > 1600:
                    factor = 1600 / max(pix.width, pix.height)
                    factor = max(factor, 0.45)
                    if factor < 1.0:
                        scale = factor
                if scale < 1.0:
                    pix = fitz.Pixmap(pix, int(pix.width * scale), int(pix.height * scale))
                if pix.alpha:
                    pix = fitz.Pixmap(pix, 0)
                img_bytes = pix.tobytes("jpeg", jpg_quality=quality)
                page.replace_image(xref, stream=img_bytes)
                count += 1
            except Exception:
                continue
    return count


def cmd_compress(args):
    src_size = os.path.getsize(args.input)
    doc = open_doc(args.input, args.password)
    level = args.level or "recommended"
    try:
        if level == "low":
            _recompress_images(doc, 82, 200)
            doc.save(args.output, garbage=4, deflate=True, clean=True)
        elif level == "recommended":
            _recompress_images(doc, 62, 150)
            doc.save(args.output, garbage=4, deflate=True, clean=True, deflate_images=True, deflate_fonts=True)
        else:
            _recompress_images(doc, 38, 100)
            doc.set_metadata({})
            doc.save(args.output, garbage=4, deflate=True, clean=True, deflate_images=True, deflate_fonts=True, use_objstms=1)
    except Exception as e:
        # fallback: structural-only compression
        try:
            doc = open_doc(args.input, args.password)
            doc.save(args.output, garbage=4, deflate=True, clean=True)
        except Exception:
            fail(f"Compression failed: {e}")
    new_size = os.path.getsize(args.output)
    if new_size >= src_size:
        os.remove(args.output)
        fail(
            "This PDF is already well optimized — compression would not reduce its size. "
            "Try the “Extreme” level."
        )
    out({
        "ok": True,
        "output": args.output,
        "orig": src_size,
        "new": new_size,
        "percent": round((1 - new_size / src_size) * 100, 1),
        "level": level,
    })


# ---------------------------------------------------------------- watermark

def cmd_watermark(args):
    doc = open_doc(args.input, args.password)
    text = (args.text or "CONFIDENTIAL").strip() or "CONFIDENTIAL"
    opacity = min(max((args.opacity or 18) / 100, 0.05), 0.9)
    size = args.fontSize or 42
    angle = int(args.rotateDeg or 45)
    for page in doc:
        w, h = page.rect.width, page.rect.height
        if angle == 45:
            # true diagonal stamp: horizontal textbox rotated via morph
            diag = math.hypot(w, h)
            pivot = fitz.Point(w / 2, h / 2)
            box = fitz.Rect(w / 2 - diag * 0.7, h / 2 - size * 1.4, w / 2 + diag * 0.7, h / 2 + size * 0.8)
            page.insert_textbox(
                box, text, fontname="hebo", fontsize=size, align=fitz.TEXT_ALIGN_CENTER,
                color=(0.2, 0.16, 0.16), fill_opacity=opacity,
                morph=(pivot, fitz.Matrix(45)),
            )
        elif angle == 90:
            box = fitz.Rect(w / 2 - size, h / 2 - w / 2, w / 2 + size, h / 2 + w / 2)
            page.insert_textbox(
                box, text, fontname="hebo", fontsize=size, align=fitz.TEXT_ALIGN_CENTER,
                color=(0.2, 0.16, 0.16), fill_opacity=opacity, rotate=90,
            )
        else:
            page.insert_textbox(
                fitz.Rect(0, h / 2 - size, w, h / 2 + size),
                text, fontname="hebo", fontsize=size, align=fitz.TEXT_ALIGN_CENTER,
                color=(0.2, 0.16, 0.16), fill_opacity=opacity,
            )
    doc.save(args.output, garbage=4, deflate=True)
    out({"ok": True, "output": args.output})


# ---------------------------------------------------------------- security

def cmd_protect(args):
    if not args.password or len(args.password) < 3:
        fail("Choose a password of at least 3 characters.")
    doc = open_doc(args.input, args.password)
    doc.save(
        args.output,
        encryption=fitz.PDF_ENCRYPT_AES_256,
        user_pw=args.password,
        owner_pw=args.password,
        garbage=4, deflate=True,
    )
    out({"ok": True, "output": args.output})


def cmd_unlock(args):
    doc = fitz.open(args.input)
    if doc.needs_pass:
        if not doc.authenticate(args.password or ""):
            fail("Wrong password — this PDF could not be unlocked.")
    doc.save(args.output, encryption=fitz.PDF_ENCRYPT_NONE, garbage=4, deflate=True)
    out({"ok": True, "output": args.output})


# ---------------------------------------------------------------- metadata

def cmd_metadata(args):
    doc = open_doc(args.input, args.password)
    if args.mode == "get":
        meta = doc.metadata or {}
        out({"ok": True, "metadata": {k: v for k, v in meta.items() if v}})
        return
    if args.mode == "strip":
        doc.set_metadata({})
    else:
        doc.set_metadata({
            "title": args.title or "",
            "author": args.author or "",
            "subject": args.subject or "",
            "keywords": args.keywords or "",
            "creator": args.author or "FileFlow",
            "producer": "FileFlow",
        })
    doc.save(args.output, garbage=4, deflate=True)
    out({"ok": True, "output": args.output})


# ---------------------------------------------------------------- images

def cmd_toimages(args):
    doc = open_doc(args.input, args.password)
    outdir = Path(args.outdir)
    outdir.mkdir(parents=True, exist_ok=True)
    dpi = int(args.dpi or 150)
    fmt = args.format or "png"
    base = Path(args.input).stem
    zoom = dpi / 72
    mat = fitz.Matrix(zoom, zoom)
    files = []
    for i, page in enumerate(doc):
        pix = page.get_pixmap(matrix=mat, alpha=(fmt == "png"))
        path = str(outdir / f"{base}-page-{i + 1:03d}.{fmt}")
        if fmt == "png":
            pix.save(path)
        elif fmt == "jpg":
            pix.save(path, jpg_quality=88)
        else:
            pix.pil_save(path, format="WEBP", quality=88)
        files.append(path)
    out({"ok": True, "files": files})


def cmd_fromimages(args):
    out_path = args.output
    page_size = args.pageSize or "fit"
    margin = int(args.margin or 0)
    sizes = {"a4": (595, 842), "letter": (612, 792)}
    doc = fitz.open()
    for img_path in args.inputs:
        try:
            img_doc = fitz.open(img_path)
            if img_doc.page_count == 0:
                img_doc.close()
                continue
            # convert via pixmap to be format-agnostic
            pix = fitz.Pixmap(img_path)
            if pix.colorspace and pix.colorspace.n > 3:
                pix = fitz.Pixmap(fitz.csRGB, pix)
            if pix.alpha:
                pix = fitz.Pixmap(pix, 0)
            if page_size == "fit":
                w, h = pix.width, pix.height
                rect = fitz.Rect(margin, margin, w + margin, h + margin)
            else:
                pw, ph = sizes[page_size]
                rect = fitz.Rect(margin, margin, pw - margin, ph - margin)
            page = doc.new_page(width=rect.width, height=rect.height)
            img_bytes = pix.tobytes("png")
            page.insert_image(page.rect, stream=img_bytes)
            img_doc.close()
        except Exception as e:
            fail(f"Could not read image {os.path.basename(img_path)}: {e}")
    if doc.page_count == 0:
        fail("No usable images found.")
    doc.save(out_path, garbage=4, deflate=True)
    out({"ok": True, "output": out_path, "pages": doc.page_count})


def main():
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="cmd", required=True)

    def add(name, fn, **kw):
        s = sub.add_parser(name)
        s.set_defaults(fn=fn)
        return s

    s = sub.add_parser("info")
    s.set_defaults(fn=cmd_info)
    s.add_argument("input")
    s.add_argument("--password", default=None)

    sp = add("merge", cmd_merge)
    sp.add_argument("output")
    sp.add_argument("inputs", nargs="+")

    s = add("split", cmd_split)
    s.add_argument("input"); s.add_argument("outdir")
    s.add_argument("--mode", default="every"); s.add_argument("--ranges", default="")
    s.add_argument("--password", default=None)

    s = add("extract", cmd_extract)
    s.add_argument("input"); s.add_argument("output")
    s.add_argument("--pages", default=""); s.add_argument("--password", default=None)

    s = add("remove", cmd_remove)
    s.add_argument("input"); s.add_argument("output")
    s.add_argument("--pages", default=""); s.add_argument("--password", default=None)

    s = add("organize", cmd_organize)
    s.add_argument("input"); s.add_argument("output")
    s.add_argument("--order", default=""); s.add_argument("--rotate", default="0")
    s.add_argument("--delete", default=""); s.add_argument("--password", default=None)

    s = add("rotate", cmd_rotate)
    s.add_argument("input"); s.add_argument("output")
    s.add_argument("--rotation", type=int, default=90)
    s.add_argument("--pages", default=""); s.add_argument("--password", default=None)

    s = add("pagenumbers", cmd_pagenumbers)
    s.add_argument("input"); s.add_argument("output")
    s.add_argument("--position", default="bottom-center")
    s.add_argument("--startAt", type=int, default=1)
    s.add_argument("--firstNumber", type=int, default=1)
    s.add_argument("--format", default="n")
    s.add_argument("--fontSize", type=int, default=11)
    s.add_argument("--password", default=None)

    s = add("compress", cmd_compress)
    s.add_argument("input"); s.add_argument("output")
    s.add_argument("--level", default="recommended"); s.add_argument("--password", default=None)

    s = add("watermark", cmd_watermark)
    s.add_argument("input"); s.add_argument("output")
    s.add_argument("--text", default="CONFIDENTIAL")
    s.add_argument("--opacity", type=float, default=18)
    s.add_argument("--fontSize", type=int, default=42)
    s.add_argument("--rotateDeg", default="45")
    s.add_argument("--password", default=None)

    s = add("protect", cmd_protect)
    s.add_argument("input"); s.add_argument("output")
    s.add_argument("--password", default="")

    s = add("unlock", cmd_unlock)
    s.add_argument("input"); s.add_argument("output")
    s.add_argument("--password", default="")

    s = add("metadata", cmd_metadata)
    s.add_argument("input"); s.add_argument("output")
    s.add_argument("--mode", default="strip")
    s.add_argument("--title", default=None); s.add_argument("--author", default=None)
    s.add_argument("--subject", default=None); s.add_argument("--keywords", default=None)
    s.add_argument("--password", default=None)

    s = add("toimages", cmd_toimages)
    s.add_argument("input"); s.add_argument("outdir")
    s.add_argument("--format", default="png"); s.add_argument("--dpi", default="150")
    s.add_argument("--password", default=None)

    s = add("fromimages", cmd_fromimages)
    s.add_argument("output"); s.add_argument("inputs", nargs="+")
    s.add_argument("--pageSize", default="fit"); s.add_argument("--margin", default="0")

    args = p.parse_args()
    try:
        args.fn(args)
    except ValueError as e:
        fail(str(e))
    except Exception as e:
        fail(f"PDF processing error: {e}")


if __name__ == "__main__":
    main()
