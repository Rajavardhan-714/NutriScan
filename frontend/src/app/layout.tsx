import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "./providers/AuthProvider";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const rawSiteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://nutriscan.app").trim();
const normalizedSiteUrl = /^https?:\/\//i.test(rawSiteUrl) ? rawSiteUrl : `https://${rawSiteUrl}`;

export const metadata: Metadata = {
  metadataBase: new URL(normalizedSiteUrl),
  title: "NutriScan — Privacy-First Food Label Safety Scanner",
  description: "Instant, transparent food label safety scoring. Your photo is not stored.",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "32x32" },
      { url: "/icons/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-cream text-deep-teal font-body antialiased selection:bg-tangerine selection:text-cream">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
