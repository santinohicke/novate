"use client";

import { ThemeProvider } from "next-themes";
import { PropsWithChildren } from "react";
import { Toaster } from "sonner";
import { LanguageSync } from "../lib/i18n";
import { NovateIdentityProvider } from "../lib/novate";
import { SolanaClientProvider } from "../lib/solana-client-context";
import { WalletProvider } from "../lib/wallet/context";
import { ClusterProvider } from "./cluster-context";

export function Providers({ children }: PropsWithChildren) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <LanguageSync />
      <ClusterProvider>
        <SolanaClientProvider>
          <WalletProvider>
            <NovateIdentityProvider>{children}</NovateIdentityProvider>
          </WalletProvider>
        </SolanaClientProvider>
        <Toaster position="bottom-right" richColors />
      </ClusterProvider>
    </ThemeProvider>
  );
}
