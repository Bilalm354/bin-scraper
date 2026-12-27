import type { Metadata, Viewport } from "next";
import { DM_Mono, Inter } from "next/font/google";
import { SiteAnalytics } from "@/components/SiteAnalytics";
import { VisitTracker } from "@/components/VisitTracker";
import { ThemeProvider } from "@/components/theme-provider";
import { ReactNode } from "react";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const dmMono = DM_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-dm-mono",
  display: "swap",
});

const title = "Bin Day | binday.org";
const description =
  "A text the night before bin day, no app needed. Free, and every UK home can sign up.";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.binday.org"),
  title,
  description,
  openGraph: {
    title,
    description,
    siteName: "binday.org",
    locale: "en_GB",
    type: "website",
  },
  twitter: { card: "summary_large_image", title, description },
  icons: {
    icon: "/favicon.ico",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${dmMono.variable}`}
      suppressHydrationWarning
    >
      <head />
      <body className="min-h-screen font-sans antialiased">
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          disableTransitionOnChange
        >
          <div>{children}</div>
        </ThemeProvider>
        <SiteAnalytics />
        <VisitTracker />
      </body>
    </html>
  );
}
