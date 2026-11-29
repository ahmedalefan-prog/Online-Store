import type { Metadata, Viewport } from "next";
import { Vazirmatn } from "next/font/google";
import { Providers } from "@/components/Providers";
import "./globals.css";

const vazir = Vazirmatn({ variable: "--font-vazir", subsets: ["arabic", "latin"], weight: ["400", "500", "600"], display: "swap" });

export const metadata: Metadata = {
  title: "بوتیک یاس — نمونهٔ آزمایشی",
  description: "نمونهٔ آزمایشی سیستم مدیریت فروشگاه پوشاک",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: [{ media: "(prefers-color-scheme: light)", color: "#edece8" }, { media: "(prefers-color-scheme: dark)", color: "#0f0f0f" }] };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl" className={vazir.variable}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
