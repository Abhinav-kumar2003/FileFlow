#!/usr/bin/env python3
"""FileFlow document conversions — real processing.

Libraries: pdf2docx, PyMuPDF, python-docx, openpyxl, python-pptx,
reportlab, weasyprint, markdown, striprtf, beautifulsoup4.
Prints JSON: {"ok": true, ...} / {"ok": false, "error": "..."}.
"""
import argparse
import io
import json
import os
import re
import sys
from pathlib import Path

def out(obj):
    print(json.dumps(obj))
    sys.stdout.flush()

def fail(msg):
    out({"ok": False, "error": msg})
    sys.exit(0)

# ------------------------------------------------------------------ PDF -> DOCX

def cmd_pdf2docx(args):
    src, dst = args.input, args.output
    from pdf2docx import Converter
    try:
        cv = Converter(src)
        cv.convert(dst)
        cv.close()
    except Exception as e:
        # fallback: extract text and build a simple DOCX so the user still
        # gets editable content instead of a hard failure
        try:
            import fitz
            from docx import Document
            doc = fitz.open(src)
            if doc.needs_pass and not doc.authenticate(""):
                fail("This PDF is password protected.")
            d = Document()
            for page in doc:
                for block in page.get_text("blocks"):
                    txt = (block[4] or "").strip()
                    if txt:
                        d.add_paragraph(txt)
            if not d.paragraphs:
                d.add_paragraph("(No extractable text found in this PDF.)")
            d.save(dst)
        except Exception as e2:
            fail(f"PDF to Word failed: {e2}")
    out({"ok": True, "output": dst})

# ------------------------------------------------------------------ PDF -> TXT

def cmd_pdf2txt(args):
    import fitz
    doc = fitz.open(args.input)
    if doc.needs_pass and not doc.authenticate(""):
        fail("This PDF is password protected.")
    parts = []
    for i, page in enumerate(doc):
        if i:
            parts.append("\n\n----- Page %d -----\n\n" % (i + 1))
        parts.append(page.get_text("text"))
    text = "".join(parts).strip()
    Path(args.output).write_text(text, encoding="utf-8")
    out({"ok": True, "output": args.output, "chars": len(text)})

# ------------------------------------------------------------------ PDF -> XLSX

def cmd_pdf2excel(args):
    import fitz
    from openpyxl import Workbook
    doc = fitz.open(args.input)
    if doc.needs_pass and not doc.authenticate(""):
        fail("This PDF is password protected.")
    wb = Workbook()
    wb.remove(wb.active)
    tables_found = 0
    for i, page in enumerate(doc, 1):
        try:
            tabs = page.find_tables()
        except Exception:
            tabs = None
        if tabs and tabs.tables:
            for ti, tab in enumerate(tabs.tables, 1):
                ws = wb.create_sheet(title=f"Page {i} - T{ti}"[:31])
                for row in tab.extract():
                    ws.append([("" if c is None else str(c)) for c in row])
                tables_found += 1
        else:
            # fallback: line-position based text grid
            words = page.get_text("words")
            if not words:
                continue
            rows = {}
            for w in words:
                y = round(w[1] / 8)
                rows.setdefault(y, []).append((w[0], w[4]))
            ws = wb.create_sheet(title=f"Page {i}"[:31])
            for y in sorted(rows):
                line = [c for _, c in sorted(rows[y])]
                ws.append(line)
            tables_found += 1
    if tables_found == 0:
        fail("No readable tables or text found in this PDF.")
    wb.save(args.output)
    out({"ok": True, "output": args.output, "tables": tables_found})

# ------------------------------------------------------------------ PDF -> PPTX

def cmd_pdf2pptx(args):
    import fitz
    from pptx import Presentation
    from pptx.util import Inches, Emu
    doc = fitz.open(args.input)
    if doc.needs_pass and not doc.authenticate(""):
        fail("This PDF is password protected.")
    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    zoom = 200 / 72
    mat = fitz.Matrix(zoom, zoom)
    for page in doc:
        pix = page.get_pixmap(matrix=mat)
        img_bytes = pix.tobytes("png")
        slide = prs.slides.add_slide(prs.slide_layouts[6])
        slide.shapes.add_picture(io.BytesIO(img_bytes), 0, 0, width=prs.slide_width, height=prs.slide_height)
        txt = (page.get_text("text") or "").strip()
        if txt:
            box = slide.shapes.add_textbox(Inches(0.4), Inches(7.05), Inches(12.5), Inches(0.4))
            box.text_frame.text = ""
    prs.save(args.output)
    out({"ok": True, "output": args.output, "slides": doc.page_count})

# ------------------------------------------------------------------ MD / HTML / TXT -> PDF

PDF_CSS = """
@page { size: A4; margin: 22mm 20mm; }
body { font-family: 'Georgia', 'DejaVu Serif', serif; font-size: 11pt; line-height: 1.62; color: #1c1718; }
h1,h2,h3,h4 { font-family: 'DejaVu Sans', 'Helvetica', sans-serif; line-height: 1.25; color: #1c1718; margin: 1.2em 0 0.5em; }
h1 { font-size: 24pt; } h2 { font-size: 18pt; } h3 { font-size: 14pt; }
p, li { margin: 0.35em 0; }
code { font-family: 'DejaVu Sans Mono', monospace; font-size: 9.5pt; background: #f3eee6; padding: 1px 5px; border-radius: 4px; }
pre { background: #f3eee6; padding: 12px 14px; border-radius: 10px; overflow-wrap: break-word; white-space: pre-wrap; }
pre code { background: none; padding: 0; }
blockquote { border-left: 4px solid #e8364f; margin: 0.8em 0; padding: 0.2em 1em; color: #554b4d; background: #fdf7f2; }
table { border-collapse: collapse; width: 100%; margin: 0.8em 0; font-size: 10pt; }
th, td { border: 1px solid #d8d0c4; padding: 6px 10px; text-align: left; }
th { background: #f3eee6; font-weight: 700; }
img { max-width: 100%; }
hr { border: none; border-top: 1px solid #d8d0c4; margin: 1.4em 0; }
a { color: #b71c31; }
"""

def cmd_render_pdf(args):
    """HTML / Markdown / TXT -> styled PDF via WeasyPrint."""
    from weasyprint import HTML
    import markdown as mdlib
    src = Path(args.input).read_bytes()
    kind = args.kind or "auto"
    name = Path(args.input).name.lower()
    if kind == "auto":
        if name.endswith((".md", ".markdown")):
            kind = "markdown"
        elif name.endswith((".html", ".htm")):
            kind = "html"
        else:
            kind = "text"
    try:
        text = src.decode("utf-8")
    except UnicodeDecodeError:
        text = src.decode("latin-1", "replace")

    if kind == "markdown":
        body = mdlib.markdown(text, extensions=["extra", "tables", "fenced_code", "sane_lists"])
        html = f"<html><body>{body}</body></html>"
    elif kind == "html":
        html = text
    else:
        import html as html_mod
        paras = []
        for block in re.split(r"\n\s*\n", text):
            if block.strip():
                paras.append(f"<p>{html_mod.escape(block).replace(chr(10), '<br/>')}</p>")
        html = f"<html><body>{''.join(paras)}</body></html>"
    try:
        HTML(string=html, base_url=os.path.dirname(args.input) or ".").write_pdf(args.output)
    except Exception as e:
        fail(f"PDF rendering failed: {e}")
    out({"ok": True, "output": args.output})

# ------------------------------------------------------------------ text -> PDF (plain, reportlab)

def cmd_txt2pdf(args):
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.units import mm
    from reportlab.pdfgen import canvas
    src = Path(args.input).read_bytes()
    try:
        text = src.decode("utf-8")
    except UnicodeDecodeError:
        text = src.decode("latin-1", "replace")
    c = canvas.Canvas(args.output, pagesize=A4)
    w, h = A4
    margin = 20 * mm
    font = "Courier" if args.monospace else "Helvetica"
    size = 10
    leading = size * 1.45
    y = h - margin
    for raw in text.split("\n"):
        line = raw.replace("\t", "    ")
        while len(line) > 95:
            c.setFont(font, size)
            c.drawString(margin, y, line[:95])
            y -= leading
            line = line[95:]
            if y < margin:
                c.showPage(); y = h - margin
        c.setFont(font, size)
        c.drawString(margin, y, line)
        y -= leading
        if y < margin:
            c.showPage(); y = h - margin
    c.save()
    out({"ok": True, "output": args.output})

# ------------------------------------------------------------------ CSV <-> XLSX

def cmd_csv2xlsx(args):
    import csv as csvmod
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill, Alignment
    delim = args.delimiter or ","
    wb = Workbook()
    ws = wb.active
    ws.title = "Sheet1"
    with open(args.input, "r", encoding="utf-8-sig", newline="") as f:
        sample = f.read(4096)
        f.seek(0)
        try:
            dialect = csvmod.Sniffer().sniff(sample, delimiters=delim if delim != "," else ",;\t|")
        except Exception:
            class dialect:
                delimiter = delim
        rows = 0
        for row in csvmod.reader(f, dialect):
            vals = []
            for v in row:
                s = str(v).strip()
                if re.match(r"^-?\d+(\.\d+)?$", s):
                    try:
                        vals.append(float(s) if "." in s else int(s))
                        continue
                    except ValueError:
                        pass
                vals.append(v)
            ws.append(vals)
            rows += 1
    if rows == 0:
        fail("The CSV file appears to be empty.")
    for cell in ws[1]:
        if cell.value is not None:
            cell.font = Font(bold=True, color="FFFFFF")
            cell.fill = PatternFill("solid", fgColor="B71C31")
            cell.alignment = Alignment(vertical="center")
    for col in ws.columns:
        letter = col[0].column_letter
        best = 0
        for c in col[:200]:
            v = str(c.value) if c.value is not None else ""
            best = max(best, len(v))
        ws.column_dimensions[letter].width = min(max(best + 2, 10), 50)
    ws.freeze_panes = "A2"
    wb.save(args.output)
    out({"ok": True, "output": args.output, "rows": rows})

def cmd_xlsx2csv(args):
    import csv as csvmod
    from openpyxl import load_workbook
    wb = load_workbook(args.input, data_only=True, read_only=True)
    outdir = Path(args.outdir)
    outdir.mkdir(parents=True, exist_ok=True)
    delim = args.delimiter or ","
    base = Path(args.input).stem
    files = []
    for ws in wb.worksheets:
        path = outdir / f"{base}-{ws.title}.csv" if len(wb.worksheets) > 1 else outdir / f"{base}.csv"
        rows = 0
        with open(path, "w", encoding="utf-8", newline="") as f:
            wr = csvmod.writer(f, delimiter=delim)
            for row in ws.iter_rows(values_only=True):
                wr.writerow(["" if v is None else v for v in row])
                rows += 1
        files.append(str(path))
    out({"ok": True, "files": files})

# ------------------------------------------------------------------ MD -> HTML (for office conversions)

def cmd_md2html(args):
    import markdown as mdlib
    text = Path(args.input).read_text(encoding="utf-8", errors="replace")
    body = mdlib.markdown(text, extensions=["extra", "tables", "fenced_code", "sane_lists", "toc"])
    html = f"""<!doctype html><html><head><meta charset="utf-8">
<style>{PDF_CSS}</style></head><body>{body}</body></html>"""
    Path(args.output).write_text(html, encoding="utf-8")
    out({"ok": True, "output": args.output})

# ------------------------------------------------------------------ text extraction for AI

def cmd_extract_text(args):
    import fitz
    path = args.input
    ext = (getattr(args, "ext", None) or Path(path).suffix.lower().lstrip(".") or "").lower()
    max_chars = int(args.maxChars or 300_000)
    text = ""
    meta = {}
    if ext == "pdf":
        doc = fitz.open(path)
        if doc.needs_pass and not doc.authenticate(""):
            fail("This PDF is password protected.")
        meta = {"pages": doc.page_count, "title": (doc.metadata or {}).get("title") or ""}
        if doc.page_count > 3 and not (doc[0].get_text() or "").strip() and not doc.is_encrypted:
            scanned = True
        else:
            scanned = False
        chunks = [page.get_text("text") for page in doc]
        text = "\n\n".join(chunks)
        meta["scannedLikely"] = scanned
    elif ext in ("docx", "odt"):
        from docx import Document as _D
        try:
            d = _D(path)
            text = "\n\n".join(p.text for p in d.paragraphs if p.text.strip())
            for t in d.tables:
                for r in t.rows:
                    text += "\n" + " | ".join(c.text.strip() for c in r.cells)
            meta = {"paragraphs": len(d.paragraphs)}
        except Exception:
            # ODT fallback
            from odf.opendocument import load
            from odf.text import P
            from odf import teletype
            d = load(path)
            ps = d.getElementsByType(P)
            text = "\n".join(teletype.extractText(p) for p in ps)
    elif ext == "doc":
        fail("Legacy .doc files need conversion first — use “Word to PDF” then “PDF to text”.")
    elif ext == "pptx":
        from pptx import Presentation
        prs = Presentation(path)
        slides = []
        for i, slide in enumerate(prs.slides, 1):
            parts = []
            for shape in slide.shapes:
                if shape.has_text_frame:
                    t = shape.text_frame.text.strip()
                    if t:
                        parts.append(t)
            slides.append(f"## Slide {i}\n" + "\n".join(parts))
        text = "\n\n".join(slides)
        meta = {"slides": len(prs.slides._sldIdLst)}
    elif ext in ("txt", "md", "csv", "tsv", "srt", "log"):
        text = Path(path).read_text(encoding="utf-8", errors="replace")
    elif ext in ("html", "htm"):
        from bs4 import BeautifulSoup
        soup = BeautifulSoup(Path(path).read_text(encoding="utf-8", errors="replace"), "html.parser")
        for tag in soup(["script", "style", "noscript"]):
            tag.decompose()
        text = soup.get_text("\n")
    elif ext == "rtf":
        from striprtf.striprtf import rtf_to_text
        text = rtf_to_text(Path(path).read_text(encoding="utf-8", errors="replace"))
    else:
        fail(f"Unsupported document type: .{ext}")
    text = re.sub(r"\n{3,}", "\n\n", text).strip()
    truncated = len(text) > max_chars
    if truncated:
        text = text[:max_chars]
    out({"ok": True, "text": text, "chars": len(text), "truncated": truncated, "meta": meta})

# ------------------------------------------------------------------ markdown -> DOCX builder (for AI outputs)

_MD_LINE = re.compile(r"^(#{1,6})\s+(.*)$")

def _add_md_runs(par, s):
    """Add text to a paragraph handling **bold**, *italic*, `code`."""
    tokens = re.split(r"(\*\*.+?\*\*|\*[^*]+?\*|`[^`]+?`)", s)
    for tok in tokens:
        if not tok:
            continue
        if tok.startswith("**") and tok.endswith("**"):
            r = par.add_run(tok[2:-2]); r.bold = True
        elif tok.startswith("*") and tok.endswith("*") and len(tok) > 2:
            r = par.add_run(tok[1:-1]); r.italic = True
        elif tok.startswith("`") and tok.endswith("`"):
            r = par.add_run(tok[1:-1]); r.font.name = "Consolas"
        else:
            par.add_run(tok)

def cmd_make_docx(args):
    from docx import Document
    from docx.shared import Pt, RGBColor, Inches
    text = Path(args.input).read_text(encoding="utf-8", errors="replace")
    doc = Document()
    style = doc.styles["Normal"]
    style.font.name = "Georgia"
    style.font.size = Pt(11)
    lines = text.split("\n")
    i = 0
    while i < len(lines):
        line = lines[i]
        stripped = line.strip()
        if not stripped:
            i += 1
            continue
        m = _MD_LINE.match(stripped)
        if m:
            level = len(m.group(1))
            h = doc.add_heading("", level=min(level, 4))
            _add_md_runs(h, m.group(2))
            i += 1
            continue
        if stripped.startswith("```"):
            i += 1
            code_lines = []
            while i < len(lines) and not lines[i].strip().startswith("```"):
                code_lines.append(lines[i])
                i += 1
            i += 1
            p = doc.add_paragraph()
            r = p.add_run("\n".join(code_lines))
            r.font.name = "Consolas"
            r.font.size = Pt(9.5)
            continue
        if re.match(r"^[-*]\s+", stripped) or re.match(r"^\d+[.)]\s+", stripped):
            ordered = bool(re.match(r"^\d+[.)]\s+", stripped))
            content = re.sub(r"^([-*]|\d+[.)])\s+", "", stripped)
            p = doc.add_paragraph(style="List Number" if ordered else "List Bullet")
            _add_md_runs(p, content)
            i += 1
            continue
        if stripped.startswith(">"):
            p = doc.add_paragraph()
            p.paragraph_format.left_indent = Inches(0.3)
            _add_md_runs(p, stripped.lstrip("> "))
            i += 1
            continue
        if stripped.startswith("|") and i + 1 < len(lines) and lines[i + 1].strip().startswith("|"):
            rows = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                cells = [c.strip() for c in lines[i].strip().strip("|").split("|")]
                if not all(re.match(r"^:?-+:?$", c or "-") for c in cells):
                    rows.append(cells)
                i += 1
            if rows:
                table = doc.add_table(rows=len(rows), cols=len(rows[0]))
                table.style = "Light Grid Accent 2"
                for ri, row in enumerate(rows):
                    for ci, cell in enumerate(row):
                        if ci < len(table.rows[ri].cells):
                            table.rows[ri].cells[ci].text = re.sub(r"\*\*|\*", "", cell)
            continue
        p = doc.add_paragraph()
        _add_md_runs(p, stripped)
        i += 1
    doc.save(args.output)
    out({"ok": True, "output": args.output})

# ------------------------------------------------------------------ probe

def cmd_probe(args):
    """Lightweight metadata probe for office documents."""
    path = args.input
    ext = (getattr(args, "ext", None) or Path(path).suffix.lower().lstrip(".") or "").lower()
    info = {}
    try:
        if ext == "pdf":
            import fitz
            doc = fitz.open(path)
            info = {"kind": "pdf", "pages": doc.page_count, "encrypted": bool(doc.needs_pass)}
            if doc.metadata:
                info["title"] = doc.metadata.get("title") or ""
                info["author"] = doc.metadata.get("author") or ""
        elif ext == "docx":
            from docx import Document
            d = Document(path)
            info = {"kind": "docx", "paragraphs": len(d.paragraphs), "tables": len(d.tables)}
        elif ext == "xlsx":
            from openpyxl import load_workbook
            wb = load_workbook(path, read_only=True)
            info = {"kind": "xlsx", "sheets": len(wb.sheetnames), "sheetNames": wb.sheetnames[:8]}
        elif ext == "pptx":
            from pptx import Presentation
            prs = Presentation(path)
            info = {"kind": "pptx", "slides": len(prs.slides._sldIdLst)}
        elif ext == "odt":
            from odf.opendocument import load
            from odf.text import P
            d = load(path)
            info = {"kind": "odt", "paragraphs": len(d.getElementsByType(P))}
        else:
            info = {"kind": ext}
    except Exception as e:
        info = {"kind": ext, "error": str(e)[:200]}
    out({"ok": True, "info": info})

def main():
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="cmd", required=True)

    s = sub.add_parser("pdf2docx"); s.add_argument("input"); s.add_argument("output"); s.set_defaults(fn=cmd_pdf2docx)
    s = sub.add_parser("pdf2txt"); s.add_argument("input"); s.add_argument("output"); s.set_defaults(fn=cmd_pdf2txt)
    s = sub.add_parser("pdf2excel"); s.add_argument("input"); s.add_argument("output"); s.set_defaults(fn=cmd_pdf2excel)
    s = sub.add_parser("pdf2pptx"); s.add_argument("input"); s.add_argument("output"); s.set_defaults(fn=cmd_pdf2pptx)
    s = sub.add_parser("render-pdf"); s.add_argument("input"); s.add_argument("output")
    s.add_argument("--kind", default="auto"); s.set_defaults(fn=cmd_render_pdf)
    s = sub.add_parser("txt2pdf"); s.add_argument("input"); s.add_argument("output")
    s.add_argument("--monospace", action="store_true"); s.set_defaults(fn=cmd_txt2pdf)
    s = sub.add_parser("csv2xlsx"); s.add_argument("input"); s.add_argument("output")
    s.add_argument("--delimiter", default=","); s.set_defaults(fn=cmd_csv2xlsx)
    s = sub.add_parser("xlsx2csv"); s.add_argument("input"); s.add_argument("outdir")
    s.add_argument("--delimiter", default=","); s.set_defaults(fn=cmd_xlsx2csv)
    s = sub.add_parser("md2html"); s.add_argument("input"); s.add_argument("output"); s.set_defaults(fn=cmd_md2html)
    s = sub.add_parser("extract-text"); s.add_argument("input")
    s.add_argument("--maxChars", default="300000"); s.add_argument("--ext", default=None); s.set_defaults(fn=cmd_extract_text)
    s = sub.add_parser("make-docx"); s.add_argument("input"); s.add_argument("output"); s.set_defaults(fn=cmd_make_docx)
    s = sub.add_parser("probe"); s.add_argument("input"); s.add_argument("--ext", default=None); s.set_defaults(fn=cmd_probe)

    args = p.parse_args()
    try:
        args.fn(args)
    except Exception as e:
        fail(f"Document processing error: {e}")

if __name__ == "__main__":
    main()
