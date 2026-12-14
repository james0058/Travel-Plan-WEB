import type { Metadata } from "next";
import Script from "next/script";
import { Fredoka, Mali } from "next/font/google";
import FloralPortalTransition from "@/components/auth/FloralPortalTransition";
import { BrownBearIcon } from "@/components/cartoon/Mascots";
import GlobalUiSoundEffects from "@/components/ui/GlobalUiSoundEffects";
import "./globals.css";

const fredoka = Fredoka({
  variable: "--font-fredoka",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const mali = Mali({
  variable: "--font-mali",
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "PuffyTrip ✈️ — วางแผนเที่ยวพาสเทลสุดน่ารักกับแก๊งเพื่อน",
  description:
    "เว็บวางแผนทริปท่องเที่ยวสไตล์การ์ตูนพาสเทล ปักหมุด Google Maps ลงแผนที่ 2 ชั้น ชวนเพื่อน Request เข้าทริป และจัดการตารางเวลา-งบประมาณร่วมกัน",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "PuffyTrip",
  },
  icons: {
    icon: [
      { url: "/plane-icon.svg?v=2", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/favicon.ico?v=2", sizes: "64x64" },
    ],
    shortcut: ["/favicon.ico?v=2"],
    apple: ["/apple-icon.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" className={`${fredoka.variable} ${mali.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-[#FFF9F0] text-[#4A3B52] selection:bg-[#FFD6E8] selection:text-[#6B2150]">
        <GlobalUiSoundEffects />
        <FloralPortalTransition />
        <div id="puffytrip-stage" className="flex-1">
          {children}
        </div>
        <footer className="py-3 px-4 flex items-center justify-center">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white/85 border border-[#F0D9E8] text-xs font-bold text-[#6E5A78]">
            <span>By James</span>
            <BrownBearIcon className="w-5 h-5" />
          </span>
        </footer>
        <Script
          src="https://accounts.google.com/gsi/client"
          strategy="afterInteractive"
        />
      </body>
    </html>
  );
}
