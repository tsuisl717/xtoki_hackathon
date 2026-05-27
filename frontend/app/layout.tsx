import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";
import { Navbar } from "@/components/Navbar";
import { NetworkGuard } from "@/components/NetworkGuard";
import { ConfigBanner } from "@/components/ConfigBanner";
import { Footer } from "@/components/Footer";
import { ReferralCapture } from "@/components/ReferralCapture";

export const metadata: Metadata = {
  title: "xToki ⚡ — on-chain OKB/USD prediction duels",
  description:
    "100-block OKB/USD up/down 1v1 prediction duels on X Layer. Fully on-chain escrow, settled from a Pyth oracle — winner takes all, no ties. Mint xToki on an OKB bonding curve.",
  icons: { icon: "/image/xtoki.ico" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hans">
      <head>
        {/* 由瀏覽器載入（build 唔使download，避開機器 TLS 攔截）。UI=Space Grotesk、數字=JetBrains Mono */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;700&family=Space+Grotesk:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans antialiased">
        <Providers>
          <ReferralCapture />
          <Navbar />
          <ConfigBanner />
          <NetworkGuard />
          <main className="mx-auto w-full max-w-7xl px-4 pb-24 pt-6">{children}</main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
