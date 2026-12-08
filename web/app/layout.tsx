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

const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebApplication",
      "@id": "https://novate.pages.dev/#app",
      "name": "Novate",
      "url": "https://novate.pages.dev",
      "applicationCategory": "FinanceApplication",
      "operatingSystem": "Web",
      "description": "Acuerdos de revenue-share con opción de compra que se ejecutan solos en Solana, para side projects que cobran en USDC. 2.º puesto en Argentina en la Dev3pack Global Hackathon 2026.",
      "inLanguage": [
        "en",
        "es"
      ],
      "codeRepository": "https://github.com/santinohicke/novate",
      "award": "2.º puesto Argentina, Dev3pack Global Hackathon 2026",
      "offers": {
        "@type": "Offer",
        "price": "0",
        "priceCurrency": "USD"
      },
      "author": {
        "@id": "https://santinohicke.com/#person"
      },
      "sameAs": [
        "https://github.com/santinohicke/novate",
        "https://youtu.be/D5NabyqE2Bg"
      ]
    },
    {
      "@type": "Person",
      "@id": "https://santinohicke.com/#person",
      "name": "Santino Hickethier",
      "alternateName": "santinohicke",
      "url": "https://santinohicke.com/",
      "email": "mailto:santinohick@gmail.com",
      "jobTitle": "Estudiante de Ingeniería Informática",
      "affiliation": {
        "@type": "CollegeOrUniversity",
        "name": "Pontificia Universidad Católica Argentina",
        "url": "https://uca.edu.ar"
      },
      "address": {
        "@type": "PostalAddress",
        "addressLocality": "Buenos Aires",
        "addressCountry": "AR"
      },
      "knowsAbout": [
        "Model Context Protocol",
        "Agentes de IA",
        "Solana",
        "Rust",
        "TypeScript",
        "RAG"
      ],
      "sameAs": [
        "https://github.com/santinohicke",
        "https://www.linkedin.com/in/santinohicke",
        "https://x.com/santinohicke"
      ]
    }
  ]
};

export const metadata: Metadata = {
  metadataBase: new URL("https://novate.pages.dev"),
  alternates: { canonical: "/" },
  authors: [{ name: "Santino Hickethier", url: "https://santinohicke.com/" }],
  creator: "Santino Hickethier",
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
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD).replace(/</g, "\\u003c") }}
        />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
