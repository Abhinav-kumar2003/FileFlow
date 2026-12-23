#!/usr/bin/env python3
"""FileFlow end-to-end test harness.

Uploads real files, runs every tool through the live API, polls jobs to
completion, then validates every output file is genuine and openable.
Usage: python3 scripts/test_fileflow.py [base_url] [only_tool_substring]
"""
import io
import json
import sys
import time
import zipfile
import requests

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000"
ONLY = sys.argv[2] if len(sys.argv) > 2 else ""
TD = "/home/z/my-project/fileflow/testdata"

results = []


def _retry_429(resp):
    """wait out rate limits (server correctly 429s burst traffic)"""
    while resp.status_code == 429:
        try:
            wait = int(resp.json().get("error", "").split("in ")[-1].rstrip(".s")) or 2
        except Exception:
            wait = 2
        time.sleep(min(wait, 10) + 0.5)
        return True
    return False


def upload(path):
    name = path.split("/")[-1]
    with open(path, "rb") as f:
        while True:
            r = requests.post(f"{BASE}/api/upload", files={"file": (name, f)}, timeout=180)
            if r.status_code == 429 and _retry_429(r):
                f.seek(0)
                continue
            break
    if r.status_code != 200:
        raise RuntimeError(f"upload {name}: {r.status_code} {r.text[:200]}")
    data = r.json()
    return data["file"]["id"]


def run_tool(tool, file_ids, options=None, expect_state="done", timeout=600):
    payload = {"tool": tool, "fileIds": file_ids, "options": options or {}}
    while True:
        r = requests.post(f"{BASE}/api/jobs", json=payload, timeout=60)
        if r.status_code == 429 and _retry_429(r):
            continue
        break
    if r.status_code not in (200, 202):
        return {"ok": False, "error": f"job create: {r.status_code} {r.text[:200]}"}
    job_id = r.json()["jobId"]
    deadline = time.time() + timeout
    while time.time() < deadline:
        j = requests.get(f"{BASE}/api/jobs/{job_id}", timeout=30).json()["job"]
        if j["state"] in ("done", "error", "cancelled"):
            if j["state"] != expect_state:
                return {"ok": False, "error": f"state={j['state']} err={j.get('error','')[:300]}"}
            return {"ok": True, "job": j}
        time.sleep(1.0)
    return {"ok": False, "error": "timeout waiting for job"}


def download_outputs(job):
    blobs = []
    for o in job["outputs"]:
        r = requests.get(f"{BASE}{o['downloadUrl']}", timeout=180)
        if r.status_code != 200:
            return blobs, {"ok": False, "error": f"download {o['name']}: {r.status_code}"}
        blobs.append((o["name"], r.content))
    return blobs, None


# ---------- validators ----------

def v_pdf(b):
    import fitz
    d = fitz.open(stream=b, filetype="pdf")
    if d.page_count < 1:
        raise ValueError("pdf has no pages")
    return f"{d.page_count}p"


def v_image(b):
    from PIL import Image
    im = Image.open(io.BytesIO(b))
    im.load()
    return f"{im.format} {im.size[0]}x{im.size[1]}"


def v_zip(b):
    z = zipfile.ZipFile(io.BytesIO(b))
    names = z.namelist()
    if not names:
        raise ValueError("empty zip")
    return f"{len(names)} files"


def v_docx(b):
    from docx import Document
    d = Document(io.BytesIO(b))
    return f"{len(d.paragraphs)} paragraphs"


def v_xlsx(b):
    from openpyxl import load_workbook
    wb = load_workbook(io.BytesIO(b))
    return f"{len(wb.sheetnames)} sheets"


def v_pptx(b):
    from pptx import Presentation
    p = Presentation(io.BytesIO(b))
    return f"{len(p.slides._sldIdLst)} slides"


def v_text(b):
    t = b.decode("utf-8", "replace")
    if len(t.strip()) == 0:
        raise ValueError("empty text")
    return f"{len(t)} chars"


def v_av(b):
    import subprocess, tempfile, os
    with tempfile.NamedTemporaryFile(suffix=".bin", delete=False) as f:
        f.write(b)
        path = f.name
    try:
        r = subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
            capture_output=True, timeout=60,
        )
        if r.returncode != 0:
            raise ValueError(r.stderr.decode()[:150])
        dur = float(r.stdout.decode().strip() or 0)
        return f"{dur:.1f}s"
    finally:
        os.unlink(path)


def v_encrypted_pdf(b):
    import fitz
    d = fitz.open(stream=b, filetype="pdf")
    if not d.needs_pass:
        raise ValueError("pdf not encrypted!")
    return "encrypted OK"


def v_md(b):
    t = b.decode("utf-8", "replace")
    if len(t.strip()) < 20:
        raise ValueError("markdown too short")
    return f"{len(t)} chars"


def v_gif(b):
    from PIL import Image
    im = Image.open(io.BytesIO(b))
    frames = getattr(im, "n_frames", 1)
    if im.format != "GIF":
        raise ValueError(f"not gif: {im.format}")
    return f"gif {frames} frames {im.size[0]}x{im.size[1]}"


def v_ico(b):
    from PIL import Image
    im = Image.open(io.BytesIO(b))
    if im.format != "ICO":
        raise ValueError(f"not ico: {im.format}")
    return "ico OK"


def v_odt(b):
    z = zipfile.ZipFile(io.BytesIO(b))
    if "content.xml" not in z.namelist():
        raise ValueError("not an odt")
    return "odt OK"


VALIDATORS = {
    "pdf": v_pdf, "png": v_image, "jpg": v_image, "webp": v_image, "gif": v_gif,
    "bmp": v_image, "tiff": v_image, "avif": v_image, "ico": v_ico,
    "zip": v_zip, "docx": v_docx, "xlsx": v_xlsx, "pptx": v_pptx, "odt": v_odt,
    "txt": v_text, "md": v_md, "csv": v_text, "html": v_text,
    "mp3": v_av, "wav": v_av, "aac": v_av, "flac": v_av, "ogg": v_av, "m4a": v_av, "opus": v_av,
    "mp4": v_av, "webm": v_av, "mov": v_av, "mkv": v_av, "avi": v_av,
}


def record(name, fn):
    if ONLY and ONLY not in name:
        return
    try:
        detail = fn()
        results.append((name, True, detail or ""))
        print(f"  PASS  {name}  {detail or ''}")
    except Exception as e:
        results.append((name, False, str(e)[:400]))
        print(f"  FAIL  {name}  {str(e)[:400]}")


def tool_case(name, tool, uploads, options=None, out_exts=None, check=None, timeout=600):
    def case():
        ids = [upload(p) for p in uploads]
        res = run_tool(tool, ids, options or {}, timeout=timeout)
        if not res["ok"]:
            raise RuntimeError(res["error"])
        job = res["job"]
        blobs, err = download_outputs(job)
        if err:
            raise RuntimeError(err["error"])
        if not blobs:
            raise RuntimeError("no outputs")
        details = []
        for oname, obytes in blobs:
            ext = oname.rsplit(".", 1)[-1].lower()
            v = VALIDATORS.get(ext)
            if v:
                details.append(f"{oname}: {v(obytes)}")
            else:
                details.append(f"{oname}: {len(obytes)}B")
            if out_exts and ext not in out_exts:
                raise RuntimeError(f"unexpected output ext {ext}")
        if check:
            check(blobs, job)
        return " | ".join(details)
    record(name, case)


def fitz_pages(b):
    import fitz
    return fitz.open(stream=b, filetype="pdf").page_count


def main():
    print(f"== FileFlow E2E against {BASE} ==")
    h = requests.get(f"{BASE}/api/health", timeout=30).json()
    print(f"health: {h['status']}")

    # --- PDF toolkit ---
    tool_case("merge-pdf", "merge-pdf", [f"{TD}/sample.pdf", f"{TD}/sample.pdf"], out_exts=["pdf"],
              check=lambda blobs, job: (
                  None if fitz_pages(blobs[0][1]) == 10 else (_ for _ in ()).throw(ValueError("expected 10 pages"))
              ))
    tool_case("split-pdf(ranges)", "split-pdf", [f"{TD}/sample.pdf"], {"mode": "ranges", "ranges": "1-2,4"}, ["pdf", "zip"])
    tool_case("split-pdf(every)", "split-pdf", [f"{TD}/sample.pdf"], {"mode": "every"}, ["pdf", "zip"])
    tool_case("extract-pages", "extract-pages", [f"{TD}/sample.pdf"], {"pages": "1-3,5"}, ["pdf"])
    tool_case("remove-pages", "remove-pages", [f"{TD}/sample.pdf"], {"pages": "2,5"}, ["pdf"])
    tool_case("organize-pdf", "organize-pdf", [f"{TD}/sample.pdf"], {"order": "3,1,2,4,5", "rotate": "90"}, ["pdf"])
    tool_case("rotate-pdf", "rotate-pdf", [f"{TD}/sample.pdf"], {"rotation": "180"}, ["pdf"])
    tool_case("page-numbers", "page-numbers", [f"{TD}/sample.pdf"], {"position": "bottom-center", "format": "page-n-of-total"}, ["pdf"])
    tool_case("compress-pdf", "compress-pdf", [f"{TD}/heavy.pdf"], {"level": "recommended"}, ["pdf"])
    tool_case("watermark-pdf", "watermark-pdf", [f"{TD}/sample.pdf"], {"text": "DRAFT"}, ["pdf"])
    tool_case("protect-pdf", "protect-pdf", [f"{TD}/sample.pdf"], {"password": "s3cret-pw"}, ["pdf"],
              check=lambda blobs, job: v_encrypted_pdf(blobs[0][1]))
    tool_case("unlock-pdf", "unlock-pdf", [f"{TD}/protected.pdf"], {"password": "test123"}, ["pdf"])
    tool_case("pdf-metadata(strip)", "pdf-metadata", [f"{TD}/sample.pdf"], {"mode": "strip"}, ["pdf"])
    tool_case("pdf-metadata(set)", "pdf-metadata", [f"{TD}/sample.pdf"], {"mode": "set", "title": "T", "author": "A"}, ["pdf"])
    tool_case("pdf-to-images", "pdf-to-images", [f"{TD}/sample.pdf"], {"format": "png", "dpi": "96"}, ["png", "zip"])
    tool_case("images-to-pdf", "images-to-pdf", [f"{TD}/sample.jpg", f"{TD}/sample.png"], {"pageSize": "a4"}, ["pdf"])

    # --- document conversion ---
    tool_case("pdf-to-word", "pdf-to-word", [f"{TD}/sample.pdf"], {}, ["docx"])
    tool_case("word-to-pdf", "word-to-pdf", [f"{TD}/sample.docx"], {}, ["pdf"])
    tool_case("pdf-to-powerpoint", "pdf-to-powerpoint", [f"{TD}/sample.pdf"], {}, ["pptx"])
    tool_case("powerpoint-to-pdf", "powerpoint-to-pdf", [f"{TD}/sample.pptx"], {}, ["pdf"])
    tool_case("pdf-to-excel", "pdf-to-excel", [f"{TD}/sample.pdf"], {}, ["xlsx"])
    tool_case("excel-to-pdf", "excel-to-pdf", [f"{TD}/sample.xlsx"], {}, ["pdf"])
    tool_case("pdf-to-text", "pdf-to-text", [f"{TD}/sample.pdf"], {}, ["txt"])
    tool_case("text-to-pdf(md)", "text-to-pdf", [f"{TD}/sample.md"], {"renderMode": "auto"}, ["pdf"])
    tool_case("text-to-pdf(html)", "text-to-pdf", [f"{TD}/sample.html"], {"renderMode": "auto"}, ["pdf"])
    tool_case("text-to-pdf(txt)", "text-to-pdf", [f"{TD}/sample.txt"], {"renderMode": "auto"}, ["pdf"])
    tool_case("markdown-to-docx", "markdown-to-docx", [f"{TD}/sample.md"], {"target": "docx"}, ["docx"])
    tool_case("markdown-to-pdf", "markdown-to-docx", [f"{TD}/sample.md"], {"target": "pdf"}, ["pdf"])
    tool_case("markdown-to-odt", "markdown-to-docx", [f"{TD}/sample.md"], {"target": "odt"}, ["odt"])
    tool_case("html-to-pdf", "html-to-pdf", [f"{TD}/sample.html"], {}, ["pdf"])
    tool_case("csv-to-excel", "csv-to-excel", [f"{TD}/sample.csv"], {}, ["xlsx"])
    tool_case("excel-to-csv", "excel-to-csv", [f"{TD}/sample.xlsx"], {"delimiter": ","}, ["csv"])

    # --- images ---
    tool_case("convert-image(png->webp)", "convert-image", [f"{TD}/sample.png"], {"format": "webp"}, ["webp"])
    tool_case("convert-image(jpg->png)", "convert-image", [f"{TD}/sample.jpg"], {"format": "png"}, ["png"])
    tool_case("convert-image(svg->png)", "convert-image", [f"{TD}/sample.svg"], {"format": "png"}, ["png"])
    tool_case("convert-image(bmp->jpg)", "convert-image", [f"{TD}/sample.bmp"], {"format": "jpg", "bg": "white"}, ["jpg"])
    tool_case("convert-image(tiff->webp)", "convert-image", [f"{TD}/sample.tiff"], {"format": "webp"}, ["webp"])
    tool_case("convert-image(png->ico)", "convert-image", [f"{TD}/sample.png"], {"format": "ico"}, ["ico"])
    tool_case("compress-image(jpg)", "compress-image", [f"{TD}/sample.jpg"], {"quality": 60}, ["jpg"])
    tool_case("compress-image(target)", "compress-image", [f"{TD}/sample.jpg"], {"targetKb": 8}, ["jpg"])
    tool_case("resize-image(percent)", "resize-image", [f"{TD}/sample.png"], {"mode": "percent", "percent": 50}, ["png"])
    tool_case("resize-image(pixels)", "resize-image", [f"{TD}/sample.png"], {"mode": "pixels", "width": 400, "height": 300, "fit": "cover"}, ["png"])
    tool_case("crop-image(percent)", "crop-image", [f"{TD}/sample.png"], {"mode": "percent", "t": 10, "r": 10, "b": 10, "l": 10}, ["png"])
    tool_case("rotate-image(90)", "rotate-image", [f"{TD}/sample.jpg"], {"op": "90"}, ["jpg"])
    tool_case("rotate-image(free)", "rotate-image", [f"{TD}/sample.png"], {"op": "free", "angle": 20, "bg": "keep"}, ["png"])
    tool_case("remove-bg(white)", "remove-bg", [f"{TD}/textimg.png"], {"mode": "white", "tolerance": 30}, ["png"])

    # --- audio ---
    tool_case("convert-audio(wav->mp3)", "convert-audio", [f"{TD}/sample.wav"], {"format": "mp3", "bitrate": "192k"}, ["mp3"])
    tool_case("convert-audio(mp3->wav)", "convert-audio", [f"{TD}/sample.mp3"], {"format": "wav"}, ["wav"])
    tool_case("convert-audio(flac->ogg)", "convert-audio", [f"{TD}/sample.flac"], {"format": "ogg"}, ["ogg"])
    tool_case("compress-audio", "compress-audio", [f"{TD}/sample.wav"], {"format": "mp3", "bitrate": "64k"}, ["mp3"])
    tool_case("trim-audio", "trim-audio", [f"{TD}/sample.wav"], {"start": "0", "end": "1.5", "format": "keep"}, ["wav"])

    # --- video ---
    tool_case("convert-video(mp4->webm)", "convert-video", [f"{TD}/sample.mp4"], {"format": "webm", "resolution": "keep", "quality": "small"}, ["webm"], timeout=900)
    tool_case("convert-video(mp4->mov)", "convert-video", [f"{TD}/sample.mp4"], {"format": "mov"}, ["mov"], timeout=900)
    tool_case("convert-video(webm->mp4)", "convert-video", [f"{TD}/sample.webm"], {"format": "mp4", "resolution": "480"}, ["mp4"], timeout=900)
    tool_case("compress-video", "compress-video", [f"{TD}/sample.mp4"], {"format": "mp4", "quality": "small"}, ["mp4"], timeout=900)
    tool_case("trim-video", "trim-video", [f"{TD}/sample.mp4"], {"start": "0", "end": "2", "format": "keep"}, ["mp4"], timeout=900)
    tool_case("video-to-gif", "video-to-gif", [f"{TD}/sample.mp4"], {"start": 0, "duration": 2, "width": 320, "fps": "10"}, ["gif"], timeout=900)
    tool_case("extract-audio", "extract-audio", [f"{TD}/sample.mp4"], {"format": "mp3", "bitrate": "128k"}, ["mp3"], timeout=900)

    # --- AI / OCR ---
    tool_case("ocr-pdf(searchable)", "ocr-pdf", [f"{TD}/sample.pdf"], {"output": "searchable", "lang": "eng"}, ["pdf"], timeout=900)
    tool_case("ocr-image(text)", "ocr-image", [f"{TD}/textimg.png"], {"output": "text", "lang": "eng"}, ["txt"],
              check=lambda blobs, job: (None if b"Invoice #48291" in blobs[0][1] else (_ for _ in ()).throw(ValueError("OCR text mismatch"))))
    tool_case("ai-summarize(points)", "ai-summarize", [f"{TD}/sample.docx"], {"style": "points", "count": "5", "downloadAs": "md"}, ["md"], timeout=900)
    tool_case("ai-summarize(docx)", "ai-summarize", [f"{TD}/sample.pdf"], {"style": "paragraph", "downloadAs": "docx"}, ["docx"], timeout=900)
    tool_case("ai-translate", "ai-translate", [f"{TD}/sample.txt"], {"target": "Hindi", "downloadAs": "docx"}, ["docx"], timeout=900)

    # --- ai-ask (sync endpoint) ---
    def ask_case():
        fid = upload(f"{TD}/sample.docx")
        r = requests.post(f"{BASE}/api/ai/ask", json={"fileId": fid, "question": "How many units of revenue are mentioned?"}, timeout=300)
        if r.status_code != 200:
            raise RuntimeError(f"{r.status_code}: {r.text[:200]}")
        ans = r.json()["answer"]
        if len(ans) < 10:
            raise RuntimeError("answer too short")
        return f"answer: {ans[:80]}..."
    record("ai-ask(sync)", ask_case)

    # --- negative tests ---
    def bad_ext():
        with open(f"{TD}/sample.png", "rb") as f:
            r = requests.post(f"{BASE}/api/upload", files={"file": ("fake.pdf", f)}, timeout=60)
        if r.status_code == 200:
            raise RuntimeError("sniffer accepted png named .pdf")
        return "rejected correctly"
    record("security: renamed file rejected", bad_ext)

    def bad_tool_file():
        fid = upload(f"{TD}/sample.png")
        r = requests.post(f"{BASE}/api/jobs", json={"tool": "merge-pdf", "fileIds": [fid], "options": {}}, timeout=60)
        if r.status_code == 202:
            raise RuntimeError("merge-pdf accepted a png")
        return "wrong type rejected"
    record("security: wrong type for tool", bad_tool_file)

    def empty_file():
        r = requests.post(f"{BASE}/api/upload", files={"file": ("empty.txt", b"")}, timeout=60)
        if r.status_code == 200:
            raise RuntimeError("empty file accepted")
        return "empty rejected"
    record("security: empty file rejected", empty_file)

    def unsigned_download():
        fid = upload(f"{TD}/sample.pdf")
        res = run_tool("pdf-to-text", [fid], {}, timeout=300)
        if not res["ok"]:
            raise RuntimeError(res["error"])
        out_id = res["job"]["outputs"][0]["fileId"]
        r = requests.get(f"{BASE}/api/files/{out_id}/download", timeout=60)
        if r.status_code == 200:
            raise RuntimeError("unsigned download allowed")
        return "signed links enforced"
    record("security: unsigned download blocked", unsigned_download)

    # --- summary ---
    print("\n== SUMMARY ==")
    fails = [r for r in results if not r[1]]
    print(f"total: {len(results)}  passed: {len(results) - len(fails)}  failed: {len(fails)}")
    if fails:
        print("\nFailed:")
        for n, _, e in fails:
            print(f"  - {n}: {e[:200]}")
        sys.exit(1)


if __name__ == "__main__":
    main()
