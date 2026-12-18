import type { Metadata } from "next";
import { GeistSans, GeistMono } from "geist/font";
import { GeistPixelSquare } from "geist/font/pixel";
import "./globals.css";

export const metadata: Metadata = {
  title: "CLOUT Inventory",
  description: "Inventory workspace for CLOUT"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable} ${GeistPixelSquare.variable}`}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
