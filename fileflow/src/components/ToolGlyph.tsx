import {
  IconPdf, IconMerge, IconSplit, IconCompress, IconRotate, IconImages, IconConvert,
  IconAudio, IconVideo, IconSparkle, IconLock, IconDoc, IconTable, IconSlides, IconText,
  IconCrop, IconResize, IconEraser, IconGif, IconExtract, IconChat, IconGlobe, IconScan,
  IconWatermark, IconShield,
} from "./Icons";

/** per-tool glyph, matched to each tool's job */
export const TOOL_ICON: Record<string, (p: { size?: number }) => React.ReactNode> = {
  "merge-pdf": IconMerge,
  "split-pdf": IconSplit,
  "extract-pages": IconExtract,
  "remove-pages": IconTrashIcon,
  "organize-pdf": IconGridIcon,
  "rotate-pdf": IconRotate,
  "page-numbers": IconText,
  "compress-pdf": IconCompress,
  "watermark-pdf": IconWatermark,
  "protect-pdf": IconLock,
  "unlock-pdf": IconShield,
  "pdf-metadata": IconDoc,
  "pdf-to-images": IconImages,
  "images-to-pdf": IconPdf,
  "pdf-to-word": IconDoc,
  "word-to-pdf": IconPdf,
  "pdf-to-powerpoint": IconSlides,
  "powerpoint-to-pdf": IconPdf,
  "pdf-to-excel": IconTable,
  "excel-to-pdf": IconPdf,
  "pdf-to-text": IconText,
  "text-to-pdf": IconPdf,
  "markdown-to-docx": IconDoc,
  "html-to-pdf": IconPdf,
  "csv-to-excel": IconTable,
  "excel-to-csv": IconTable,
  "convert-image": IconConvert,
  "compress-image": IconCompress,
  "resize-image": IconResize,
  "crop-image": IconCrop,
  "rotate-image": IconRotate,
  "remove-bg": IconEraser,
  "convert-audio": IconAudio,
  "compress-audio": IconCompress,
  "trim-audio": IconCrop,
  "convert-video": IconVideo,
  "compress-video": IconCompress,
  "trim-video": IconCrop,
  "video-to-gif": IconGif,
  "extract-audio": IconAudio,
  "ai-summarize": IconSparkle,
  "ai-ask": IconChat,
  "ai-translate": IconGlobe,
  "ocr-pdf": IconScan,
  "ocr-image": IconScan,
};

function IconTrashIcon(p: { size?: number }) {
  return <IconTrashFallback {...p} />;
}
function IconGridIcon(p: { size?: number }) {
  return <IconGridFallback {...p} />;
}

function IconTrashFallback(p: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={p.size ?? 22} height={p.size ?? 22} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 7h14M10 7V5h4v2M8 7l.7 13h6.6L16 7" />
    </svg>
  );
}
function IconGridFallback(p: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={p.size ?? 22} height={p.size ?? 22} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="4" y="4" width="7" height="7" rx="1.6" />
      <rect x="13" y="4" width="7" height="7" rx="1.6" />
      <rect x="4" y="13" width="7" height="7" rx="1.6" />
      <rect x="13" y="13" width="7" height="7" rx="1.6" />
    </svg>
  );
}

export function ToolGlyph({ slug, size = 22 }: { slug: string; size?: number }) {
  const Icon = TOOL_ICON[slug] || IconPdf;
  return <Icon size={size} />;
}
