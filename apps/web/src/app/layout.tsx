import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { InstallOverlay } from "@/components/install-overlay";
import { ServiceWorker } from "@/components/service-worker";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: { default: "Musclit", template: "%s · Musclit" },
  description: "Turn a gym clip into an Instagram Reel with muscle overlays.",
  applicationName: "Musclit",
  appleWebApp: { capable: true, title: "Musclit", statusBarStyle: "default" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: "#ffffff", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-dvh antialiased">
        {children}
        <InstallOverlay />
        <ServiceWorker />
      </body>
    </html>
  );
}
