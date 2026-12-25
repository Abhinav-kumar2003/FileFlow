# ---------- deps ----------
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install --no-audit --no-fund

# ---------- builder ----------
FROM deps AS builder
COPY . .
RUN npx next build && \
    cp -r public .next/standalone/public && \
    cp -r .next/static .next/standalone/.next/static

# ---------- python deps ----------
FROM python:3.12-slim-bookworm AS pydeps
WORKDIR /pyinstall
RUN pip install --no-cache-dir pymupdf pypdf pdf2docx python-docx openpyxl \
    python-pptx odfpy striprtf markdown beautifulsoup4 pytesseract pillow numpy weasyprint

# ---------- runtime ----------
FROM python:3.12-slim-bookworm AS runner
WORKDIR /app

# system engines: LibreOffice (office docs), FFmpeg (audio/video), Tesseract (OCR), Cairo/Pango (WeasyPrint)
RUN apt-get update && apt-get install -y --no-install-recommends \
      libreoffice libreoffice-writer libreoffice-calc libreoffice-impress \
      ffmpeg tesseract-ocr tesseract-ocr-eng tesseract-ocr-hin \
      fonts-dejavu libcairo2 libpango-1.0-0 libpangocairo-1.0-0 \
      && rm -rf /var/lib/apt/lists/*

COPY --from=pydeps /usr/local/lib/python3.12/site-packages /usr/local/lib/python3.12/site-packages
COPY --from=pydeps /usr/local/bin /usr/local/bin
COPY --from=builder /usr/local/bin/node /usr/local/bin/node

ENV NODE_ENV=production \
    FILEFLOW_PYTHON=python3 \
    FILEFLOW_DATA_DIR=/data \
    PORT=3000

COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/py ./py

EXPOSE 3000
VOLUME ["/data"]

CMD ["sh", "-c", "HOSTNAME=0.0.0.0 PORT=${PORT:-3000} node server.js"]
