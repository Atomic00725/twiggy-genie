import type { Metadata, Viewport } from "next";
import { Anek_Devanagari } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

/** Made for both English and Hindi. Its width can change too: headings are wide, bills are narrow. */
const font = Anek_Devanagari({ subsets: ["latin", "devanagari"], axes: ["wdth"], variable: "--font" });

export const metadata: Metadata = {
  title: "Twiggy Genie",
  description: "Order food by chatting. Works in Twiggy or in any AI assistant that supports MCP.",
};

export const viewport: Viewport = { themeColor: "#14492f" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={font.variable}>
      <body>{children}</body>
    </html>
  );
}
