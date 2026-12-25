# ---------- deps ----------
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install --no-audit --no-fund

# ---------- python deps ----------
FROM python:3.12-slim-bookworm AS pydeps
WORKDIR /pyinstall
RUN pip install --no-cache-dir pymupdf pypdf pdf2docx python-docx openpyxl \
    python-pptx odfpy striprtf markdown beautifulsoup4 pytesseract pillow numpy weasyprint

# ---------- runtime ----------
FROM node:22-bookworm-slim AS runner
WORKDIR /app

# system engines: LibreOffice (office docs), FFmpeg (audio/video), Tesseract (OCR)
RUN apt-get update && apt-get install -y --no-install-recommends \
      libreoffice libreoffice-writer libreoffice-calc libreoffice-impress \
      ffmpeg tesseract-ocr tesseract-ocr-eng tesseract-ocr-hin \
      python3 python3-pip fonts-dejavu \
      && rm -rf /var/lib/apt/lists/*

COPY --from=pydeps /usr/local/lib/python3.12/site-packages /usr/local/lib/python3.12/site-packages
COPY --from=pydeps /usr/local/bin /usr/local/bin

ENV NODE_ENV=production \
    FILEFLOW_PYTHON=python3 \
    FILEFLOW_DATA_DIR=/data \
    PORT=3000

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# build the app (standalone output) and copy static/public assets for standalone server
RUN npx next build && \
    cp -r public .next/standalone/public && \
    cp -r .next/static .next/standalone/.next/static

EXPOSE 3000
VOLUME ["/data"]

HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://localhost:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["sh", "-c", "HOSTNAME=0.0.0.0 PORT=${PORT:-3000} node .next/standalone/server.js"]
