/** Tiny stroke icon set — consistent with ForYou's soft, friendly glyph language. */

const base = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

function Svg({ children, size = 22 }: { children: React.ReactNode; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} {...base} aria-hidden>
      {children}
    </svg>
  );
}

export const IconPdf = (p: { size?: number }) => (
  <Svg {...p}>
    <path d="M7 3h7l4 4v14H7z" />
    <path d="M14 3v4h4" />
    <path d="M9.5 15.5c2-1.2 3.4-3.2 3.4-4.8 0-1-.6-1.7-1.4-1.7-1.6 0-2.2 2.6-.8 5 1.4 2.4 3.4 3 4.8 2.2" />
  </Svg>
);

export const IconMerge = (p: { size?: number }) => (
  <Svg {...p}>
    <path d="M4 8h6v8H4z" />
    <path d="M14 10h6v6h-6z" />
    <path d="M10 12h4m-2-2v4" />
  </Svg>
);

export const IconSplit = (p: { size?: number }) => (
  <Svg {...p}>
    <path d="M5 5h14v6H5z" />
    <path d="M5 15h6v4H5zM13 15h6v4h-6z" />
    <path d="M12 11v4" />
  </Svg>
);

export const IconCompress = (p: { size?: number }) => (
  <Svg {...p}>
    <rect x="4" y="4" width="16" height="16" rx="3" />
    <path d="M12 8v3m0 0-1.5-1.5M12 11l1.5-1.5M12 16v-3m0 0-1.5 1.5M12 13l1.5 1.5" />
  </Svg>
);

export const IconRotate = (p: { size?: number }) => (
  <Svg {...p}>
    <path d="M4.5 12a7.5 7.5 0 1 1 2.2 5.3" />
    <path d="M4.5 12v-4m0 4h4" />
    <path d="M19.5 12v4" opacity=".4" />
  </Svg>
);

export const IconImages = (p: { size?: number }) => (
  <Svg {...p}>
    <rect x="3" y="5" width="14" height="11" rx="2" />
    <path d="M7 19h12a2 2 0 0 0 2-2V8" />
    <circle cx="7.5" cy="9" r="1.4" />
    <path d="m5 14 3.5-3 3 2.5L15 10.5" />
  </Svg>
);

export const IconConvert = (p: { size?: number }) => (
  <Svg {...p}>
    <path d="M4 8h13l-3-3m3 3-3 3" />
    <path d="M20 16H7l3-3m-3 3 3 3" />
  </Svg>
);

export const IconAudio = (p: { size?: number }) => (
  <Svg {...p}>
    <path d="M9 18V6l8-2v12" />
    <circle cx="7" cy="18" r="2" />
    <circle cx="15" cy="16" r="2" />
  </Svg>
);

export const IconVideo = (p: { size?: number }) => (
  <Svg {...p}>
    <rect x="3" y="6" width="13" height="12" rx="2.5" />
    <path d="m16 12 5-3.5v7L16 12z" />
  </Svg>
);

export const IconSparkle = (p: { size?: number }) => (
  <Svg {...p}>
    <path d="M12 4c.6 3.6 2.4 5.4 6 6-3.6.6-5.4 2.4-6 6-.6-3.6-2.4-5.4-6-6 3.6-.6 5.4-2.4 6-6z" />
    <path d="M19 15.5c.3 1.5 1 2.2 2.5 2.5-1.5.3-2.2 1-2.5 2.5-.3-1.5-1-2.2-2.5-2.5 1.5-.3 2.2-1 2.5-2.5z" />
  </Svg>
);

export const IconLock = (p: { size?: number }) => (
  <Svg {...p}>
    <rect x="5" y="10" width="14" height="10" rx="2.5" />
    <path d="M8 10V7.5a4 4 0 0 1 8 0V10" />
    <path d="M12 14v2.5" />
  </Svg>
);

export const IconDoc = (p: { size?: number }) => (
  <Svg {...p}>
    <path d="M7 3h7l4 4v14H7z" />
    <path d="M14 3v4h4" />
    <path d="M10 13h6M10 16.5h6M10 9.5h2" />
  </Svg>
);

export const IconTable = (p: { size?: number }) => (
  <Svg {...p}>
    <rect x="4" y="5" width="16" height="14" rx="2" />
    <path d="M4 10h16M10 10v9M15 10v9" />
  </Svg>
);

export const IconSlides = (p: { size?: number }) => (
  <Svg {...p}>
    <rect x="4" y="5" width="16" height="11" rx="2" />
    <path d="M12 16v3M8 19h8" />
    <path d="m9.5 8.5 5 2-5 2z" />
  </Svg>
);

export const IconText = (p: { size?: number }) => (
  <Svg {...p}>
    <path d="M6 6h12M12 6v12" />
  </Svg>
);

export const IconCrop = (p: { size?: number }) => (
  <Svg {...p}>
    <path d="M7 3v14a2 2 0 0 0 2 2h12" />
    <path d="M3 7h14a2 2 0 0 1 2 2v12" />
  </Svg>
);

export const IconResize = (p: { size?: number }) => (
  <Svg {...p}>
    <path d="M4 4h6M4 4v6M4 4l6 6M20 20h-6M20 20v-6M20 20l-6-6" />
    <rect x="3" y="13" width="8" height="8" rx="1.5" opacity=".45" />
  </Svg>
);

export const IconEraser = (p: { size?: number }) => (
  <Svg {...p}>
    <path d="m5 15 6-6a2.4 2.4 0 0 1 3.4 0l3.6 3.6a2.4 2.4 0 0 1 0 3.4L15 19H9l-4-4z" />
    <path d="M9 19h11" opacity=".5" />
  </Svg>
);

export const IconGif = (p: { size?: number }) => (
  <Svg {...p}>
    <rect x="3" y="6" width="18" height="12" rx="2.5" />
    <path d="M11 10.2a2.6 2.6 0 1 0 0 3.6M13.2 10h3M13.2 12.4h2.2M13.2 12.4v2.4" />
  </Svg>
);

export const IconExtract = (p: { size?: number }) => (
  <Svg {...p}>
    <path d="M7 3h7l4 4v14H7z" />
    <path d="M14 3v4h4" />
    <path d="M12 11v6m0 0-2-2m2 2 2-2" />
  </Svg>
);

export const IconTrash = (p: { size?: number }) => (
  <Svg {...p}>
    <path d="M5 7h14M10 7V5h4v2M8 7l.7 13h6.6L16 7" />
  </Svg>
);

export const IconDownload = (p: { size?: number }) => (
  <Svg {...p}>
    <path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" />
  </Svg>
);

export const IconUpload = (p: { size?: number }) => (
  <Svg {...p}>
    <path d="M12 15V4m0 0-4 4m4-4 4 4M5 20h14" />
  </Svg>
);

export const IconChat = (p: { size?: number }) => (
  <Svg {...p}>
    <path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-4 4V6z" />
    <path d="M8 9h8M8 12h5" />
  </Svg>
);

export const IconGlobe = (p: { size?: number }) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M3.5 12h17M12 3.5c2.5 2.3 3.8 5.2 3.8 8.5s-1.3 6.2-3.8 8.5c-2.5-2.3-3.8-5.2-3.8-8.5s1.3-6.2 3.8-8.5z" />
  </Svg>
);

export const IconScan = (p: { size?: number }) => (
  <Svg {...p}>
    <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" />
    <path d="M7 12h10" />
  </Svg>
);

export const IconWatermark = (p: { size?: number }) => (
  <Svg {...p}>
    <rect x="4" y="4" width="16" height="16" rx="2.5" />
    <path d="m8 16 8-8" opacity=".5" />
    <path d="M9.5 6.5 17.5 14.5" opacity=".9" />
  </Svg>
);

export const IconGrid = (p: { size?: number }) => (
  <Svg {...p}>
    <rect x="4" y="4" width="7" height="7" rx="1.6" />
    <rect x="13" y="4" width="7" height="7" rx="1.6" />
    <rect x="4" y="13" width="7" height="7" rx="1.6" />
    <rect x="13" y="13" width="7" height="7" rx="1.6" />
  </Svg>
);

export const IconShield = (p: { size?: number }) => (
  <Svg {...p}>
    <path d="M12 3.5 19 6v6c0 4.4-3 7.6-7 8.5-4-.9-7-4.1-7-8.5V6l7-2.5z" />
    <path d="m9.2 11.8 2 2 3.6-3.6" />
  </Svg>
);

export const IconClock = (p: { size?: number }) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </Svg>
);

export const IconEye = (p: { size?: number }) => (
  <Svg {...p}>
    <path d="M3.5 12S6.5 6.5 12 6.5 20.5 12 20.5 12 17.5 17.5 12 17.5 3.5 12 3.5 12z" />
    <circle cx="12" cy="12" r="2.6" />
  </Svg>
);
