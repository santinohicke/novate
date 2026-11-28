"use client";

import { Check, Copy, ExternalLink, LogOut, Wallet } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ellipsify } from "../lib/explorer";
import { useBalance } from "../lib/hooks/use-balance";
import { t, useLanguage } from "../lib/i18n";
import { lamportsToSolString } from "../lib/lamports";
import { useWallet } from "../lib/wallet/context";
import { useCluster } from "./cluster-context";

export function WalletButton() {
  const { connectors, connect, disconnect, wallet, status, error } =
    useWallet();
  const { lang } = useLanguage();
  const { getExplorerUrl } = useCluster();

  const [isOpen, setIsOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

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
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && isOpen) {
        close();
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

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
          ref={triggerRef}
          type="button"
          onClick={() => (isOpen ? close() : open())}
          aria-expanded={isOpen}
          aria-haspopup="dialog"
          className="relative inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-full bg-accent px-3.5 py-1.5 text-xs font-semibold text-accent-foreground whitespace-nowrap touch-manipulation transition-[filter,transform] duration-150 ease-out hover:brightness-95 active:scale-[0.98] after:absolute after:-inset-y-1 after:inset-x-0 after:content-[''] motion-reduce:transition-none motion-reduce:active:scale-100 sm:px-4 sm:text-sm"
        >
          <Wallet size={15} strokeWidth={2} aria-hidden="true" />
          <span>{t(lang, "Connect wallet", "Conectar wallet")}</span>
        </button>

        {isOpen && (
          <div
            role="dialog"
            aria-label={t(
              lang,
              "Choose a Solana wallet",
              "Elegí una wallet de Solana"
            )}
            className="absolute right-0 top-full z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-popover p-4 text-popover-foreground shadow-[var(--shadow-popover)]"
          >
            <p className="font-display text-sm font-semibold text-foreground">
              {t(lang, "Choose a Solana wallet", "Elegí una wallet (Solana)")}
            </p>
            <p className="mt-1 mb-3 text-xs leading-relaxed text-muted-foreground">
              {t(
                lang,
                "Connecting your wallet is your login — no account or password needed.",
                "Conectar tu wallet es tu inicio de sesión: no necesitás cuenta ni contraseña."
              )}
            </p>
            <div className="space-y-1.5">
              {connectors.length === 0 ? (
                <div className="space-y-2.5 rounded-xl border border-border bg-surface px-3 py-3 text-xs leading-relaxed text-muted-foreground">
                  <p>
                    <span className="font-semibold text-foreground">
                      {t(
                        lang,
                        "No Solana wallet found in this browser.",
                        "No encontramos una wallet de Solana en este navegador."
                      )}
                    </span>{" "}
                    {t(
                      lang,
                      "Install one (it's free), switch it to devnet (test network, no real money) and reload this page.",
                      "Instalá una (es gratis), pasala a devnet (red de prueba, sin plata real) y recargá esta página."
                    )}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { name: "Phantom", href: "https://phantom.com/download" },
                      {
                        name: "Solflare",
                        href: "https://solflare.com/download",
                      },
                    ].map((w) => (
                      <a
                        key={w.name}
                        href={w.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-9 items-center rounded-full border border-border-strong bg-card px-3 text-xs font-semibold text-foreground hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      >
                        {t(lang, `Get ${w.name}`, `Instalar ${w.name}`)}
                      </a>
                    ))}
                  </div>
                </div>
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
                    className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl border border-transparent px-3 py-2 text-left text-sm font-medium transition-colors duration-150 hover:border-border hover:bg-surface disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none"
                  >
                    {connector.icon && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={connector.icon}
                        alt=""
                        className="size-5 rounded"
                      />
                    )}
                    <span>{connector.name}</span>
                  </button>
                ))
              )}
            </div>
            {status === "connecting" && (
              <p className="mt-2.5 text-xs text-muted-foreground">
                {t(lang, "Connecting…", "Conectando…")}
              </p>
            )}
            {error != null && (
              <p className="mt-2.5 text-xs font-medium text-status-danger-fg">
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
        ref={triggerRef}
        type="button"
        onClick={() => (isOpen ? close() : open())}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label={t(
          lang,
          `Connected wallet ${ellipsify(address ?? "", 4)}`,
          `Wallet conectada ${ellipsify(address ?? "", 4)}`
        )}
        className="relative inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-foreground whitespace-nowrap touch-manipulation transition-colors duration-150 ease-out hover:bg-surface after:absolute after:-inset-y-1 after:inset-x-0 after:content-[''] motion-reduce:transition-none sm:text-sm"
      >
        <span
          aria-hidden="true"
          className="size-2 shrink-0 rounded-full bg-status-active-fg"
        />
        <span className="font-mono tabular-nums">
          {ellipsify(address ?? "", 4)}
        </span>
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label={t(lang, "Wallet details", "Detalles de tu wallet")}
          className="absolute right-0 top-full z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-popover p-4 text-popover-foreground shadow-[var(--shadow-popover)]"
        >
          <div className="mb-3">
            <p className="text-xs text-muted-foreground">
              {t(lang, "Balance", "Saldo")}
            </p>
            <p className="font-display text-lg font-bold tabular-nums">
              {balance.lamports != null
                ? lamportsToSolString(balance.lamports)
                : "\u2014"}{" "}
              <span className="font-sans text-sm font-normal text-muted-foreground">
                SOL
              </span>
            </p>
          </div>

          <div className="mb-3 rounded-xl border border-border bg-surface px-3 py-2">
            <p className="break-all font-mono text-xs tabular-nums text-foreground">
              {address}
            </p>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-border bg-card px-3 py-2 text-xs font-medium text-foreground transition-colors duration-150 hover:bg-surface motion-reduce:transition-none"
            >
              {copied ? (
                <Check size={13} strokeWidth={2} aria-hidden="true" />
              ) : (
                <Copy size={13} strokeWidth={2} aria-hidden="true" />
              )}
              <span>
                {copied
                  ? t(lang, "Copied", "Copiado")
                  : t(lang, "Copy address", "Copiar dirección")}
              </span>
            </button>
            <a
              href={getExplorerUrl(`/address/${address}`)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full border border-border bg-card px-3 py-2 text-xs font-medium text-foreground transition-colors duration-150 hover:bg-surface motion-reduce:transition-none"
            >
              <span>{t(lang, "Verify", "Verificar")}</span>
              <ExternalLink size={13} strokeWidth={2} aria-hidden="true" />
            </a>
          </div>

          <button
            type="button"
            onClick={() => {
              disconnect();
              close();
            }}
            className="mt-2 inline-flex min-h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border border-status-danger-border bg-transparent px-3 py-2 text-xs font-semibold text-status-danger-fg transition-colors duration-150 hover:bg-status-danger-bg motion-reduce:transition-none"
          >
            <LogOut size={13} strokeWidth={2} aria-hidden="true" />
            <span>{t(lang, "Disconnect", "Desconectar")}</span>
          </button>
        </div>
      )}
    </div>
  );
}
