import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "FileFlow — Every File. Every Format. One Powerful Workspace.",
    short_name: "FileFlow",
    description:
      "Convert, compress, merge and edit PDFs, documents, images, audio and video — with AI built in.",
    start_url: "/",
    display: "standalone",
    background_color: "#f3eee6",
    theme_color: "#e8364f",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
