"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { toast } from "sonner";
import type { ReactNode } from "react";
import { ellipsify } from "../lib/explorer";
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

const NAV_ITEMS = [
  { href: "/", label: "Panel de acuerdos" },
  { href: "/crear", label: "Publicar (Dev)" },
  { href: "/operar", label: "Operar (Abiertos)" },
];

export function NovateShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const identity = useActiveIdentity();
  const { cluster, getExplorerUrl } = useCluster();

  const handleResetDemo = () => {
    resetMockDeals();
    toast.success("Datos de demostración restaurados.");
  };

  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <GridBackground />

      <div className="relative z-10 flex min-h-screen flex-col">
        <header className="border-b border-border-low bg-background/80 backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
            <div className="flex items-center gap-6">
              <Link
                href="/"
                className="flex items-center gap-2 text-base font-black tracking-tight"
              >
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-xs font-black text-primary-foreground">
                  N
                </span>
                <span>Novate</span>
              </Link>

              <nav className="flex flex-wrap items-center gap-1">
                {NAV_ITEMS.map((item) => {
                  const active =
                    item.href === "/"
                      ? pathname === "/"
                      : pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                        active
                          ? "bg-cream text-foreground"
                          : "text-muted hover:bg-cream/60 hover:text-foreground"
                      }`}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="flex items-center gap-2.5">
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
                      Simulación local (MOCK=1)
                    </span>
                    {identity.source === "wallet" ? (
                      <span className="text-muted">
                        Usando wallet real:{" "}
                        <span className="font-mono text-foreground">
                          {ellipsify(identity.address ?? "", 4)}
                        </span>
                      </span>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-muted">Rol activo sin wallet:</span>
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

                  <button
                    type="button"
                    onClick={handleResetDemo}
                    className="cursor-pointer text-xs font-medium text-muted underline underline-offset-2 transition hover:text-foreground"
                  >
                    Reiniciar datos demo
                  </button>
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
                        {ellipsify(NOVATE_PROGRAM_ID, 4)}
                      </a>
                    </span>
                  </div>
                  <span className="text-muted">
                    {identity.address
                      ? `Firmante: ${ellipsify(identity.address, 4)}`
                      : "Conectá tu wallet arriba a la derecha para firmar"}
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
          Novate · Revenue-share con opción de compra en Solana · El repo y
          dominio se transfieren off-chain según el acuerdo.
        </footer>
      </div>
    </div>
  );
}
