import type { Metadata } from "next";
import { Geist, Geist_Mono, Geist_Pixel } from "next/font/google";
import "./globals.css";

const sans = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });
// Dot-matrix display face for big readouts; the ELSH axis switches its pixels to round dots (see .font-pixel).
const pixel = Geist_Pixel({ subsets: ["latin"], axes: ["ELSH"], variable: "--font-geist-pixel", display: "swap" });

const description =
  "Paste a public GitHub repo and get an interactive architecture graph, a grounded bug radar, and a guided walkthrough for new contributors.";

export const metadata: Metadata = {
  // Absolute URL for the social image. Netlify sets URL; on Vercel Next.js detects it; elsewhere set URL yourself.
  ...(process.env.URL && { metadataBase: new URL(process.env.URL) }),
  title: { default: "RepoLens — Understand any codebase in under a minute", template: "%s · RepoLens" },
  description,
  openGraph: { title: "RepoLens", description, type: "website" },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} ${pixel.variable}`}>
      <body>{children}</body>
    </html>
  );
}
