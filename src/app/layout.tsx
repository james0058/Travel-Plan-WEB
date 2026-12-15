import type { Metadata } from "next";
import Script from "next/script";
import { Fredoka, IBM_Plex_Sans_Thai, Mali, Space_Grotesk } from "next/font/google";
import FloralPortalTransition from "@/components/auth/FloralPortalTransition";
import { BrownBearIcon } from "@/components/cartoon/Mascots";
import DarkAmbientBackdrop from "@/components/ui/DarkAmbientBackdrop";
import GlobalUiSoundEffects from "@/components/ui/GlobalUiSoundEffects";
import { ThemeProvider } from "@/lib/theme/theme-provider";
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

const ibmThai = IBM_Plex_Sans_Thai({
  variable: "--font-ibm-thai",
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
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
    <html
      lang="th"
      suppressHydrationWarning
      className={`${fredoka.variable} ${mali.variable} ${ibmThai.variable} ${spaceGrotesk.variable} h-full antialiased`}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{if(localStorage.getItem('puffytrip_theme')==='dark'){document.documentElement.dataset.theme='dark';document.documentElement.classList.add('theme-dark');}var p=location.pathname||'';if(p.indexOf('/login')!==0&&p.indexOf('/auth/callback')!==0&&p.indexOf('/recap')!==0){document.documentElement.dataset.arrivalPending='1';}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col bg-[#FFF9F0] text-[#4A3B52] selection:bg-[#FFD6E8] selection:text-[#6B2150]">
        <ThemeProvider>
          <DarkAmbientBackdrop />
          <GlobalUiSoundEffects />
          <FloralPortalTransition />
          <div id="puffytrip-stage" className="flex-1">
            {children}
          </div>
          <footer className="py-3 px-4 flex items-center justify-center">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white/85 border border-[#F0D9E8] text-xs font-bold text-[#6E5A78]">
              <span>By James</span>
              <BrownBearIcon className="w-5 h-5" />
              <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-[#FFE3EC] text-[#9D2B54] text-[10px] font-extrabold tracking-wide">
                v1.0.0
              </span>
            </span>
          </footer>
        </ThemeProvider>
        <Script
          src="https://accounts.google.com/gsi/client"
          strategy="afterInteractive"
        />
      </body>
    </html>
  );
}
