import type { Metadata, Viewport } from "next";
import { Anuphan, Bai_Jamjuree } from "next/font/google";
import "./globals.css";

const display = Bai_Jamjuree({
  variable: "--display",
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});
const text = Anuphan({ variable: "--text", subsets: ["thai", "latin"], display: "swap" });

export const metadata: Metadata = {
  title: "กรุงเทพฯ 99 กล้อง · Bangkok, 99 cameras",
  description:
    "Bangkok has two rush hours. Most roads only get one. One day of the city through 99 real traffic cameras.",
};
export const viewport: Viewport = { themeColor: "#07080b" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th" className={`${display.variable} ${text.variable}`}>
      <body>{children}</body>
    </html>
  );
}
