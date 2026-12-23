#!/usr/bin/env python3
"""FileFlow OCR — Tesseract-based text extraction, searchable PDF creation.

Commands:
  ocr-pdf   <input.pdf> <outdir> --lang eng --dpi 200   -> {"files": [searchable.pdf, text.txt]}
  ocr-image <outdir> --lang eng <img1> <img2> ...       -> {"text": "...", "files": [...]}
"""
import argparse
import glob
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

import fitz  # PyMuPDF
from pypdf import PdfWriter

def out(obj):
    print(json.dumps(obj))
    sys.stdout.flush()

def fail(msg):
    out({"ok": False, "error": msg})
    sys.exit(0)

def run_tess(cmd, timeout=120):
    try:
        r = subprocess.run(cmd, capture_output=True, timeout=timeout)
        if r.returncode != 0:
            raise RuntimeError(r.stderr.decode(errors="replace")[:300])
        return r
    except FileNotFoundError:
        fail("Tesseract OCR engine is not installed on the server.")
    except subprocess.TimeoutExpired:
        fail("OCR took too long on this file.")

def cmd_ocr_pdf(args):
    src = args.input
    lang = args.lang or "eng"
    dpi = int(args.dpi or 200)
    outdir = Path(args.outdir)
    outdir.mkdir(parents=True, exist_ok=True)
    base = Path(src).stem

    doc = fitz.open(src)
    if doc.needs_pass and not doc.authenticate(""):
        fail("This PDF is password protected.")
    if doc.page_count > 120:
        fail("OCR supports up to 120 pages per job.")

    zoom = dpi / 72
    mat = fitz.Matrix(zoom, zoom)
    tmp = Path(tempfile.mkdtemp(prefix="ocr-"))
    page_pdfs = []
    all_text = []

    for i, page in enumerate(doc):
        pix = page.get_pixmap(matrix=mat)
        img_path = tmp / f"page-{i:03d}.png"
        pix.save(str(img_path))
        # per-page searchable pdf + text
        pdf_base = tmp / f"page-{i:03d}"
        run_tess(["tesseract", str(img_path), str(pdf_base), "-l", lang, "pdf", "txt"])
        page_pdfs.append(str(pdf_base) + ".pdf")
        txt_file = str(pdf_base) + ".txt"
        if os.path.exists(txt_file):
            all_text.append(f"----- Page {i + 1} -----\n" + Path(txt_file).read_text(encoding="utf-8", errors="replace"))

    if not page_pdfs:
        fail("No pages could be processed by OCR.")

    writer = PdfWriter()
    for p in page_pdfs:
        writer.append(p)
    pdf_out = outdir / f"{base}-searchable.pdf"
    with open(pdf_out, "wb") as f:
        writer.write(f)

    txt_out = outdir / f"{base}-ocr.txt"
    txt_out.write_text("\n\n".join(all_text), encoding="utf-8")

    out({"ok": True, "files": [str(pdf_out), str(txt_out)], "pages": len(page_pdfs)})

def cmd_ocr_image(args):
    lang = args.lang or "eng"
    outdir = Path(args.outdir)
    outdir.mkdir(parents=True, exist_ok=True)
    base = Path(args.inputs[0]).stem
    texts = []
    tmp = Path(tempfile.mkdtemp(prefix="ocr-img-"))
    pdf_out = None

    for idx, img in enumerate(args.inputs):
        stem = f"{base}" if len(args.inputs) == 1 else f"{base}-{idx + 1}"
        txt_base = tmp / f"{stem}"
        run_tess(["tesseract", img, str(txt_base), "-l", lang, "txt"])
        texts.append(Path(str(txt_base) + ".txt").read_text(encoding="utf-8", errors="replace"))
        if args.output == "searchable":
            run_tess(["tesseract", img, str(txt_base), "-l", lang, "pdf"])

    combined = "\n\n".join(t.strip() for t in texts)
    if not combined.strip():
        fail("No text detected in the image(s).")

    files = []
    if args.output == "text":
        dst = outdir / f"{base}-ocr.txt"
        dst.write_text(combined, encoding="utf-8")
        files.append(str(dst))
    elif args.output == "markdown":
        dst = outdir / f"{base}-ocr.md"
        lines = combined.split("\n")
        md = "\n".join(
            (f"**{ln.strip()}**" if ln.strip() and len(lines) > 1 and ln == lines[0] else ln)
            for ln in lines
        )
        dst.write_text(md, encoding="utf-8")
        files.append(str(dst))
    else:  # searchable pdf
        writer = PdfWriter()
        for p in glob.glob(str(tmp / "*.pdf")):
            writer.append(p)
        pdf_out = outdir / f"{base}-searchable.pdf"
        with open(pdf_out, "wb") as f:
            writer.write(f)
        files.append(str(pdf_out))

    out({"ok": True, "files": files, "text": combined[:2000]})

def main():
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("ocr-pdf")
    s.add_argument("input"); s.add_argument("outdir")
    s.add_argument("--lang", default="eng"); s.add_argument("--dpi", default="200")
    s.set_defaults(fn=cmd_ocr_pdf)
    s = sub.add_parser("ocr-image")
    s.add_argument("outdir")
    s.add_argument("--lang", default="eng"); s.add_argument("--output", default="text")
    s.add_argument("inputs", nargs="+")
    s.set_defaults(fn=cmd_ocr_image)
    args = p.parse_args()
    try:
        args.fn(args)
    except Exception as e:
        fail(f"OCR error: {e}")

if __name__ == "__main__":
    main()
