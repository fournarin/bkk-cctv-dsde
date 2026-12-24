import type { Metadata, Viewport } from "next";
import { Anuphan, Inter } from "next/font/google";
import "./globals.css";

const latin = Inter({ variable: "--latin", subsets: ["latin"], display: "swap" });
const thai = Anuphan({ variable: "--thai", subsets: ["thai"], display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL("https://bangkok-99-cameras.onrender.com"),
  title: "กรุงเทพฯ 99 กล้อง · Bangkok, 99 cameras",
  description:
    "A 3D map of Bangkok that shows when traffic is heavy at 99 cameras, 25 to 31 August 2026.",
  twitter: { card: "summary_large_image" },
};
export const viewport: Viewport = { themeColor: "#0a0d14", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th" className={`${latin.variable} ${thai.variable}`}>
      <body>{children}</body>
    </html>
  );
}
