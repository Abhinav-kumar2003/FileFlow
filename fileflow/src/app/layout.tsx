import type { Metadata, Viewport } from "next";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import SwRegister from "@/components/SwRegister";

export const metadata: Metadata = {
  title: {
    default: "FileFlow — Every File. Every Format. One Powerful Workspace.",
    template: "%s · FileFlow",
  },
  description:
    "Convert, compress, merge and edit PDFs, documents, images, audio and video — with AI summarization, translation and OCR built in. Fast, private, no clutter.",
  applicationName: "FileFlow",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/apple-icon.png" }],
  },
  openGraph: {
    title: "FileFlow — Every File. Every Format. One Powerful Workspace.",
    description:
      "45+ real file tools: PDF, Word, Excel, PowerPoint, images, audio, video + AI summaries, translation and OCR.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#f3eee6",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Header />
        <main>{children}</main>
        <Footer />
        <SwRegister />
      </body>
    </html>
  );
}
