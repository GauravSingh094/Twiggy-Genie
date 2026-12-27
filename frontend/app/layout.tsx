import type { Metadata, Viewport } from "next";
import { Mukta } from "next/font/google";
import "./globals.css";

// next/font downloads the font at build time and serves it from this site: no request to Google at run time
const body = Mukta({ subsets: ["latin"], weight: ["400", "600", "700", "800"], variable: "--font-body", display: "swap" });

export const metadata: Metadata = { title: "Genie by Twiggy", description: "Order Indian food by chatting with Genie.", icons: { icon: "data:," } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#38203C" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={body.variable}>
      <head>
        {/* only the picture for this screen size, with high priority */}
        <link rel="preload" as="image" href="/food/hero-phone.webp" media="(max-width: 700px)" fetchPriority="high" />
        <link rel="preload" as="image" href="/food/hero.webp" media="(min-width: 701px)" fetchPriority="high" />
      </head>
      <body>{children}</body>
    </html>
  );
}
