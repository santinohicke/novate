"use client";

import { useMemo } from "react";
import { useWallet } from "../wallet/context";
import type { UploadWallet } from "./index";

/** Wallet conectada con su `signMessage`, para firmar la subida de imágenes. */
export function useUploadWallet(): UploadWallet | null {
  const { wallet: session } = useWallet();
  return useMemo(
    () =>
      session
        ? {
            address: session.account.address,
            signMessage: session.signMessage,
          }
        : null,
    [session]
  );
}
