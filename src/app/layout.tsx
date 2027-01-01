
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Providers from "@/components/Providers";
import GlobalLogout from "@/components/GlobalLogout";
import { Suspense } from "react";
import { Analytics } from "@vercel/analytics/next";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "KLICL CAMS | Asset Management System",
  description:
    "Kilimanjaro International Leather Industries Company Asset Management System",
};

export default function RootLayout({
  children,
}: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="relative min-h-full flex flex-col">
        <Providers>
          <div className="relative z-10 flex min-h-full flex-1 flex-col">
            {children}
          </div>

          <Suspense fallback={null}>
            <GlobalLogout />
          </Suspense>
        </Providers>

        <Analytics />
      </body>
    </html>
  );
}
