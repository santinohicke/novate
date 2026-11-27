"use client";

import { useState, useRef, useEffect } from "react";
import { useWallet } from "../lib/wallet/context";
import { useBalance } from "../lib/hooks/use-balance";
import { lamportsToSolString } from "../lib/lamports";
import { ellipsify } from "../lib/explorer";
import { t, useLanguage } from "../lib/i18n";
import { useCluster } from "./cluster-context";

export function WalletButton() {
  const { connectors, connect, disconnect, wallet, status, error } =
    useWallet();
  const { lang } = useLanguage();

  const { getExplorerUrl } = useCluster();
  const [isOpen, setIsOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const address = wallet?.account.address;
  const balance = useBalance(address);

  const open = () => setIsOpen(true);
  const close = () => setIsOpen(false);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        close();
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleCopy = async () => {
    if (!address) return;
    await navigator.clipboard.writeText(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (status !== "connected") {
    return (
      <div className="relative" ref={ref}>
        <button
          type="button"
          onClick={() => (isOpen ? close() : open())}
          className="cursor-pointer rounded-lg bg-primary px-4 py-2 text-xs font-medium text-primary-foreground shadow-xs transition hover:bg-primary/90"
        >
          {t(lang, "Connect wallet", "Conectar wallet")}
        </button>

        {isOpen && (
          <div className="absolute right-0 top-full z-50 mt-2 w-72 rounded-xl border border-border-low bg-card p-3 shadow-lg">
            <p className="mb-1 text-xs font-semibold text-foreground">
              {t(lang, "Choose a Solana wallet", "Elegí una wallet (Solana)")}
            </p>
            <p className="mb-2.5 text-[11px] leading-snug text-muted">
              {t(
                lang,
                "Connecting your wallet is your login — no account or password needed.",
                "Conectar tu wallet es tu inicio de sesión: no necesitás cuenta ni contraseña."
              )}
            </p>
            <div className="space-y-1">
              {connectors.length === 0 ? (
                <p className="rounded-lg bg-cream/60 px-3 py-2 text-xs text-muted">
                  {t(
                    lang,
                    "No compatible extension detected (Phantom, Solflare, Backpack). In mock mode you can use the demo roles below.",
                    "No se detectó una extensión compatible (Phantom, Solflare, Backpack). En modo demo podés usar los roles abajo."
                  )}
                </p>
              ) : (
                connectors.map((connector) => (
                  <button
                    key={connector.id}
                    type="button"
                    onClick={async () => {
                      try {
                        await connect(connector.id);
                        close();
                      } catch {
                        // los errores de conexión se muestran desde el contexto
                      }
                    }}
                    disabled={status === "connecting"}
                    className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition hover:bg-cream disabled:pointer-events-none disabled:opacity-50"
                  >
                    {connector.icon && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={connector.icon}
                        alt=""
                        className="h-5 w-5 rounded"
                      />
                    )}
                    <span>{connector.name}</span>
                  </button>
                ))
              )}
            </div>
            {status === "connecting" && (
              <p className="mt-2 text-xs text-muted">
                {t(lang, "Connecting...", "Conectando...")}
              </p>
            )}
            {error != null && (
              <p className="mt-2 text-xs text-destructive">
                {error instanceof Error ? error.message : String(error)}
              </p>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => (isOpen ? close() : open())}
        className="flex cursor-pointer items-center gap-2 rounded-lg border border-border-low bg-card px-3 py-2 text-xs font-medium transition hover:bg-cream"
      >
        <span className="h-2 w-2 rounded-full bg-green-500" />
        <span className="font-mono">{ellipsify(address!, 4)}</span>
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full z-50 mt-2 w-72 rounded-xl border border-border-low bg-card p-4 shadow-lg">
          <div className="mb-3">
            <p className="text-xs text-muted">
              {t(lang, "Balance", "Saldo")}
            </p>
            <p className="text-lg font-bold tabular-nums">
              {balance.lamports != null
                ? lamportsToSolString(balance.lamports)
                : "\u2014"}{" "}
              <span className="text-sm font-normal text-muted">SOL</span>
            </p>
          </div>

          <div className="mb-3 rounded-lg border border-border-low bg-cream/50 px-3 py-2">
            <p className="break-all font-mono text-xs">{address}</p>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="flex-1 cursor-pointer rounded-lg border border-border-low bg-card px-3 py-2 text-xs font-medium transition hover:bg-cream"
            >
              {copied
                ? t(lang, "Copied", "Copiado")
                : t(lang, "Copy address", "Copiar dirección")}
            </button>
            <a
              href={getExplorerUrl(`/address/${address}`)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 rounded-lg border border-border-low bg-card px-3 py-2 text-center text-xs font-medium transition hover:bg-cream"
            >
              {t(lang, "Verify on Solana", "Verificar en Solana")}
            </a>
          </div>

          <button
            type="button"
            onClick={() => {
              disconnect();
              close();
            }}
            className="mt-2 w-full cursor-pointer rounded-lg border border-border-low bg-card px-3 py-2 text-xs font-medium text-destructive transition hover:bg-destructive/10"
          >
            {t(lang, "Disconnect", "Desconectar")}
          </button>
        </div>
      )}
    </div>
  );
}
