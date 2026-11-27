"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { toast } from "sonner";
import type { ReactNode } from "react";
import { ellipsify } from "../lib/explorer";
import { t, useLanguage } from "../lib/i18n";
import {
  DEMO_WALLETS,
  IS_MOCK_MODE,
  NOVATE_PROGRAM_ID,
  resetMockDeals,
  useActiveIdentity,
} from "../lib/novate";
import { useCluster } from "./cluster-context";
import { ClusterSelect } from "./cluster-select";
import { GridBackground } from "./grid-background";
import { ThemeToggle } from "./theme-toggle";
import { WalletButton } from "./wallet-button";

export function NovateShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const identity = useActiveIdentity();
  const { cluster, getExplorerUrl } = useCluster();
  const { lang, setLang } = useLanguage();

  const handleResetDemo = () => {
    resetMockDeals();
    toast.success(
      t(lang, "Demo data restored.", "Datos de demostración restaurados.")
    );
  };

  const hasWallet = identity.address !== null;

  const navItems = [
    {
      href: "/explorar",
      label: t(lang, "Explore", "Explorar"),
      active: pathname === "/" || pathname.startsWith("/explorar"),
      visible: true,
    },
    {
      href: "/mis-publicaciones",
      label: t(lang, "My Listings", "Mis publicaciones"),
      active: pathname.startsWith("/mis-publicaciones"),
      visible: hasWallet,
    },
    {
      href: "/mis-negociaciones",
      label: t(lang, "My Negotiations", "Mis negociaciones"),
      active: pathname.startsWith("/mis-negociaciones"),
      visible: hasWallet,
    },
    {
      href: "/mis-acuerdos",
      label: t(lang, "My Deals", "Mis acuerdos"),
      active: pathname.startsWith("/mis-acuerdos"),
      visible: hasWallet,
    },
  ].filter((item) => item.visible);

  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <GridBackground />

      <div className="relative z-10 flex min-h-screen flex-col">
        <header className="border-b border-border-low bg-background/80 backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
            <div className="flex items-center gap-6">
              <Link
                href="/explorar"
                className="flex items-center gap-2 text-base font-black tracking-tight"
              >
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-xs font-black text-primary-foreground">
                  N
                </span>
                <span>Novate</span>
              </Link>

              <nav className="flex flex-wrap items-center gap-1">
                {navItems.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                      item.active
                        ? "bg-cream text-foreground"
                        : "text-muted hover:bg-cream/60 hover:text-foreground"
                    }`}
                  >
                    {item.label}
                  </Link>
                ))}
              </nav>
            </div>

            <div className="flex items-center gap-2">
              {/* Selector de idioma EN / ES */}
              <div
                className="inline-flex items-center rounded-lg border border-border-low bg-card p-0.5 text-[11px] font-semibold"
                role="group"
                aria-label="Language selector"
              >
                <button
                  type="button"
                  onClick={() => setLang("en")}
                  className={`cursor-pointer rounded-md px-2 py-1 transition ${
                    lang === "en"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setLang("es")}
                  className={`cursor-pointer rounded-md px-2 py-1 transition ${
                    lang === "es"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  ES
                </button>
              </div>

              <ThemeToggle />
              <ClusterSelect />
              <WalletButton />
            </div>
          </div>

          <div className="border-t border-border-low bg-cream/40">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-2 text-xs">
              {IS_MOCK_MODE ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 font-medium text-amber-600 dark:text-amber-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                      {t(lang, "Local simulation (MOCK=1)", "Simulación local (MOCK=1)")}
                    </span>
                    {identity.source === "wallet" ? (
                      <span className="text-muted">
                        {t(lang, "Connected wallet:", "Wallet conectada:")}{" "}
                        <span className="font-mono text-foreground">
                          {ellipsify(identity.address ?? "", 4)}
                        </span>
                      </span>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-muted">
                          {t(lang, "Active demo wallet:", "Rol activo sin wallet:")}
                        </span>
                        {DEMO_WALLETS.map((w) => {
                          const selected = w.id === identity.demoWalletId;
                          return (
                            <button
                              key={w.id}
                              type="button"
                              onClick={() => identity.setDemoWalletId(w.id)}
                              className={`cursor-pointer rounded-md border px-2 py-0.5 font-medium transition ${
                                selected
                                  ? "border-foreground/30 bg-card text-foreground shadow-2xs"
                                  : "border-transparent text-muted hover:bg-card/60 hover:text-foreground"
                              }`}
                              title={`${w.label} (${w.address})`}
                            >
                              {w.role}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="hidden text-muted sm:inline">
                      {t(
                        lang,
                        "Connecting your wallet is your login.",
                        "Conectar tu wallet es tu inicio de sesión."
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={handleResetDemo}
                      className="cursor-pointer text-xs font-medium text-muted underline underline-offset-2 transition hover:text-foreground"
                    >
                      {t(lang, "Reset demo data", "Reiniciar datos demo")}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-medium text-emerald-700 dark:text-emerald-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      On-chain · {cluster}
                    </span>
                    <span className="text-muted">
                      Program:{" "}
                      <a
                        href={getExplorerUrl(`/address/${NOVATE_PROGRAM_ID}`)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono text-foreground underline underline-offset-2"
                      >
                        {t(lang, "Verify on Solana", "Verificar en Solana")} (
                        {ellipsify(NOVATE_PROGRAM_ID, 4)})
                      </a>
                    </span>
                  </div>
                  <span className="text-muted">
                    {identity.address
                      ? `${t(lang, "Signed in as", "Sesión:")} ${ellipsify(identity.address, 4)}`
                      : t(
                          lang,
                          "Connecting your wallet is your login — connect top-right to publish or negotiate.",
                          "Conectar tu wallet es tu inicio de sesión: conectala arriba a la derecha para publicar o negociar."
                        )}
                  </span>
                </>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">
          {children}
        </main>

        <footer className="border-t border-border-low py-5 text-center text-xs text-muted">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-4 gap-y-1 px-6">
            <span>
              {t(
                lang,
                "Novate · Revenue-share with buyout option on Solana · Product code and domain transfer off-chain upon signing.",
                "Novate · Revenue-share con opción de compra en Solana · El código y dominio se transfieren off-chain al firmar."
              )}
            </span>
            <Link
              href="/como-funciona"
              className="font-semibold text-foreground underline underline-offset-2 hover:opacity-80"
            >
              {t(lang, "How it works", "Cómo funciona")}
            </Link>
          </div>
        </footer>
      </div>
    </div>
  );
}
