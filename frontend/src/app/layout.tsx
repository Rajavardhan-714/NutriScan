import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "./providers/AuthProvider";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://nutriscan.app"),
  title: "NutriScan — Privacy-First Food Label Safety Scanner",
  description: "Instant, transparent food label safety scoring. Your photo is not stored.",
  icons: {
    icon: "/icons/icon.svg",
    apple: "/icons/icon.svg",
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
