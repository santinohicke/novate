import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Sitio 100% estático (Cloudflare Pages): todo habla con Solana desde el navegador.
  output: "export",
  images: { unoptimized: true },
  serverExternalPackages: ["ws"],
  // @solana/kit-plugin-payer's browser bundle has a spurious `import 'fs'`
  // from the payerFromFile export. Stub it out for the client bundle.
  turbopack: {
    resolveAlias: {
      fs: { browser: "./empty-module.js" },
    },
  },
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.fallback = { ...config.resolve.fallback, fs: false };
    }
    return config;
  },
};

export default nextConfig;
