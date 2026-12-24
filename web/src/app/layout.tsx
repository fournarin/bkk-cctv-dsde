import type { Metadata, Viewport } from "next";
import { Chonburi, Noto_Sans_Thai } from "next/font/google";
import "./globals.css";

const display = Chonburi({
  variable: "--display",
  subsets: ["thai", "latin"],
  weight: "400",
  display: "swap",
});
const text = Noto_Sans_Thai({ variable: "--text", subsets: ["thai", "latin"], display: "swap" });

export const metadata: Metadata = {
  title: "กรุงเทพฯ 99 กล้อง · Bangkok, 99 cameras",
  description:
    "Bangkok has two rush hours. Most spots lean to one. One day of the city, measured by 99 traffic cameras.",
};
export const viewport: Viewport = { themeColor: "#2a100b" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th" className={`${display.variable} ${text.variable}`}>
      <body>{children}</body>
    </html>
  );
}
