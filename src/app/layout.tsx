import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { Nav } from "@/components/Nav";
import { THEME_INIT_SCRIPT } from "@/components/theme";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "AI Job Hunter",
  description: "Resume-matched job search with tailored applications",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f5ef" },
    { media: "(prefers-color-scheme: dark)", color: "#0c1416" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      // The theme script and browser extensions change <html> attributes before hydration.
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        {/* Applies light/dark before the first paint, so the page never flashes. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col bg-bg text-fg print:bg-white">
        <header className="sticky top-0 z-20 border-b border-line bg-surface/80 backdrop-blur-md print:hidden">
          <div className="relative mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2.5">
            <Link href="/" className="group flex items-center gap-2.5" aria-label="AI Job Hunter home">
              <Image
                src="/logo-mark.png"
                alt=""
                width={36}
                height={36}
                priority
                className="rounded-lg shadow-card ring-1 ring-line transition-transform duration-200 group-hover:scale-105"
              />
              <span className="text-base font-semibold tracking-tight text-fg">
                Job Hunter{" "}
                <span className="rounded-md bg-primary-soft px-1.5 py-0.5 text-xs font-semibold text-primary-strong">AI</span>
              </span>
            </Link>
            {/* Nav reads the current path, which is only known at request time. */}
            <Suspense fallback={<div className="h-9" />}>
              <Nav />
            </Suspense>
          </div>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:py-8 print:max-w-none print:p-0">{children}</main>
        <footer className="border-t border-line py-4 text-center text-xs text-faint print:hidden">
          Job Hunter AI · your data stays in your account
        </footer>
      </body>
    </html>
  );
}
