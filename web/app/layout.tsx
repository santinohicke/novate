import type { Metadata } from "next";
import { Geist_Mono, Inter, Outfit } from "next/font/google";
import "./globals.css";
import { Providers } from "./components/providers";

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
  weight: ["600", "700"],
  display: "swap",
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://novate.pages.dev"),
  title: "Novate — Revenue-share & buyout option on Solana",
  description:
    "Fork a dead side project. Make it earn. On-chain revenue-share agreements with a buyout option in USDC on Solana.",
  // El favicon (app/icon.svg, se adapta a pestaña clara u oscura) y el ícono de Apple
  // (app/apple-icon.png) los toma Next.js por convención de archivos.
  openGraph: {
    type: "website",
    url: "https://novate.pages.dev",
    siteName: "Novate",
    title: "Novate — Fork a dead side project. Make it earn.",
    description:
      "On-chain revenue-share agreements with a buyout option in USDC on Solana.",
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "Novate: Fork a dead side project. Make it earn.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Novate — Fork a dead side project. Make it earn.",
    description:
      "On-chain revenue-share agreements with a buyout option in USDC on Solana.",
    images: ["/og.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${outfit.variable} ${inter.variable} ${geistMono.variable}`}
    >
      <body className="min-h-dvh antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
