import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { InstallOverlay } from "@/components/install-overlay";
import { ServiceWorker } from "@/components/service-worker";
import "./globals.css";

// Geist and Geist Mono: SIL Open Font License 1.1.
const geist = Geist({ subsets: ["latin"], variable: "--font-geist" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });

export const metadata: Metadata = {
  title: { default: "Musclit", template: "%s · Musclit" },
  description: "Turn a gym clip into an Instagram Reel with muscle overlays.",
  applicationName: "Musclit",
  appleWebApp: { capable: true, title: "Musclit", statusBarStyle: "default" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: "#f7f6f2", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable}`}>
      <body className="min-h-dvh antialiased">
        {children}
        <InstallOverlay />
        <ServiceWorker />
      </body>
    </html>
  );
}
