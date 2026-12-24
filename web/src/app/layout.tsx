import type { Metadata, Viewport } from "next";
import { Anuphan, Inter } from "next/font/google";
import "./globals.css";

const latin = Inter({ variable: "--latin", subsets: ["latin"], display: "swap" });
const thai = Anuphan({ variable: "--thai", subsets: ["thai"], display: "swap" });

export const metadata: Metadata = {
  title: "กรุงเทพฯ 99 กล้อง · Bangkok, 99 cameras",
  description:
    "A live 3D map of Bangkok that shows when each road is busy, from 99 traffic cameras.",
};
export const viewport: Viewport = { themeColor: "#0a0d14", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th" className={`${latin.variable} ${thai.variable}`}>
      <body>{children}</body>
    </html>
  );
}
