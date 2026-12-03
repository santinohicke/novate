"use client";

import { ExternalLink, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { toast } from "sonner";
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
import { ThemeToggle } from "./theme-toggle";
import { BrandMark } from "./brand-mark";
import { WalletButton } from "./wallet-button";

const GITHUB_URL = "https://github.com/santinohicke/novate";
const AUTHOR = {
  email: "santinohick@gmail.com",
  site: "https://santinohicke.pages.dev/",
  github: "https://github.com/santinohicke",
  linkedin: "https://www.linkedin.com/in/santinohicke",
  x: "https://x.com/santinohicke",
};
const SCROLL_THRESHOLD_PX = 24;

function subscribeScroll(listener: () => void): () => void {
  window.addEventListener("scroll", listener, { passive: true });
  return () => window.removeEventListener("scroll", listener);
}

function getScrolledSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  return window.scrollY >= SCROLL_THRESHOLD_PX;
}

function getServerScrolledSnapshot(): boolean {
  return false;
}

function LanguageSwitch({
  lang,
  setLang,
}: {
  lang: "en" | "es";
  setLang: (next: "en" | "es") => void;
}) {
  return (
    <div
      className="inline-flex items-center rounded-full border border-border bg-card p-0.5 text-xs font-semibold"
      role="group"
      aria-label={t(lang, "Language selector", "Selector de idioma")}
    >
      <button
        type="button"
        onClick={() => setLang("en")}
        aria-pressed={lang === "en"}
        className={`relative min-h-8 min-w-11 cursor-pointer rounded-full px-2.5 py-1 transition-colors duration-150 after:absolute after:-inset-y-1.5 after:inset-x-0 after:content-[''] motion-reduce:transition-none ${
          lang === "en"
            ? "bg-accent text-accent-foreground"
            : "text-muted-foreground hover:text-foreground"
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLang("es")}
        aria-pressed={lang === "es"}
        className={`relative min-h-8 min-w-11 cursor-pointer rounded-full px-2.5 py-1 transition-colors duration-150 after:absolute after:-inset-y-1.5 after:inset-x-0 after:content-[''] motion-reduce:transition-none ${
          lang === "es"
            ? "bg-accent text-accent-foreground"
            : "text-muted-foreground hover:text-foreground"
        }`}
      >
        ES
      </button>
    </div>
  );
}

function BrandLogo({ onClick }: { onClick?: () => void }) {
  return (
    <Link
      href="/"
      onClick={onClick}
      className="inline-flex min-h-10 shrink-0 items-center gap-2.5 rounded-full pr-1 font-display text-lg font-bold tracking-tight text-foreground"
    >
      <BrandMark className="h-7 w-auto shrink-0 text-foreground" />
      <span className="text-xl lowercase leading-none">novate</span>
    </Link>
  );
}

export function NovateShell({
  children,
  mainClassName = "",
}: {
  children: ReactNode;
  mainClassName?: string;
}) {
  const pathname = usePathname();
  const identity = useActiveIdentity();
  const { cluster, getExplorerUrl } = useCluster();
  const { lang, setLang } = useLanguage();

  const scrolled = useSyncExternalStore(
    subscribeScroll,
    getScrolledSnapshot,
    getServerScrolledSnapshot
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  const closeMobileMenu = useCallback((restoreFocus = true) => {
    setMobileMenuOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => {
        menuButtonRef.current?.focus();
      });
    }
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const rafId = requestAnimationFrame(() => {
      closeButtonRef.current?.focus();
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeMobileMenu(true);
        return;
      }

      if (e.key === "Tab" && sheetRef.current) {
        const focusables = sheetRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      cancelAnimationFrame(rafId);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileMenuOpen, closeMobileMenu]);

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
      active: pathname.startsWith("/explorar"),
      visible: true,
    },
    {
      href: "/publicar",
      label: t(lang, "Publish project", "Publicar proyecto"),
      active: pathname.startsWith("/publicar"),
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
    <div className="relative flex min-h-dvh flex-col bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-full focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-accent-foreground"
      >
        {t(lang, "Skip to main content", "Ir al contenido principal")}
      </a>

      {/* Header en burbuja: suelto arriba (< 24px), cápsula flotante al bajar en escritorio; cápsula compacta siempre en mobile */}
      {/* sticky (no fixed): ocupa su lugar en el flujo, así ningún cálculo raro del navegador
          (por ejemplo, Safari en iOS 26 corriendo los elementos fijos) lo pone encima del contenido.
          El padding de abajo reemplaza al antiguo espaciador (72 px en mobile, 76 px en escritorio). */}
      <header className="pointer-events-none sticky top-0 z-40 px-3 pb-1 pt-3 sm:px-6 lg:pb-5 lg:pt-0">
        <div
          data-scrolled={scrolled ? "true" : "false"}
          className={`pointer-events-auto mx-auto flex h-14 w-full max-w-[1040px] items-center justify-between gap-2 rounded-full border px-3 sm:px-4 transition-[transform,opacity,background-color,border-color,box-shadow] duration-[220ms] ease-out motion-reduce:transition-none ${
            scrolled
              ? "border-border bg-[var(--header-glass)] shadow-[var(--shadow-bubble)] backdrop-blur-md lg:translate-y-3"
              : "border-border bg-[var(--header-glass)] shadow-[var(--shadow-bubble)] backdrop-blur-md lg:translate-y-2 lg:border-transparent lg:bg-transparent lg:shadow-none lg:backdrop-blur-none"
          }`}
        >
          <BrandLogo />

          <nav
            aria-label={t(lang, "Primary navigation", "Navegación principal")}
            className="hidden items-center gap-1 lg:flex"
          >
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={item.active ? "page" : undefined}
                className={`inline-flex min-h-9 items-center rounded-full px-3.5 py-1.5 text-sm whitespace-nowrap transition-colors duration-150 motion-reduce:transition-none ${
                  item.active
                    ? "bg-[var(--accent-soft)] font-semibold text-accent-ink"
                    : "font-medium text-muted-foreground hover:bg-surface hover:text-foreground"
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="hidden items-center gap-2 lg:flex">
            <LanguageSwitch lang={lang} setLang={setLang} />
            <ThemeToggle />
            <WalletButton />
          </div>

          <div className="flex items-center gap-1.5 lg:hidden">
            <WalletButton />
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-sheet"
              aria-label={t(lang, "Open menu", "Abrir menú")}
              className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors duration-150 hover:bg-surface motion-reduce:transition-none"
            >
              <Menu size={18} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Hoja de navegación mobile desde arriba */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            aria-hidden="true"
            onClick={() => closeMobileMenu(true)}
            className="fixed inset-0 bg-foreground/25 backdrop-blur-[2px]"
          />
          <div
            ref={sheetRef}
            id="mobile-nav-sheet"
            role="dialog"
            aria-modal="true"
            aria-label={t(lang, "Navigation menu", "Menú de navegación")}
            className="animate-sheet-in relative mx-3 mt-3 rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-popover)]"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <BrandLogo onClick={() => closeMobileMenu(false)} />
              <button
                ref={closeButtonRef}
                type="button"
                onClick={() => closeMobileMenu(true)}
                aria-label={t(lang, "Close menu", "Cerrar menú")}
                className="inline-flex size-11 cursor-pointer items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors duration-150 hover:bg-surface motion-reduce:transition-none"
              >
                <X size={18} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>

            <nav
              aria-label={t(lang, "Mobile navigation", "Navegación móvil")}
              className="flex flex-col gap-1 py-3"
            >
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => closeMobileMenu(false)}
                  aria-current={item.active ? "page" : undefined}
                  className={`flex min-h-11 items-center rounded-xl px-3.5 py-2.5 text-base transition-colors duration-150 motion-reduce:transition-none ${
                    item.active
                      ? "bg-[var(--accent-soft)] font-semibold text-accent-ink"
                      : "font-medium text-foreground hover:bg-surface"
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </nav>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
              <div className="flex items-center gap-2">
                <LanguageSwitch lang={lang} setLang={setLang} />
                <ThemeToggle />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Solo en simulación local (NEXT_PUBLIC_NOVATE_MOCK=1) */}
      {IS_MOCK_MODE && (
        <div className="border-b border-border bg-surface/70">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-status-waiting-border bg-status-waiting-bg px-2.5 py-0.5 font-medium text-status-waiting-fg">
                {t(
                  lang,
                  "Local simulation (MOCK=1)",
                  "Simulación local (MOCK=1)"
                )}
              </span>
              {identity.source === "wallet" ? (
                <span className="text-muted-foreground">
                  {t(lang, "Connected wallet:", "Wallet conectada:")}{" "}
                  <span className="font-mono text-foreground tabular-nums">
                    {ellipsify(identity.address ?? "", 4)}
                  </span>
                </span>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-muted-foreground">
                    {t(lang, "Active demo wallet:", "Rol activo sin wallet:")}
                  </span>
                  {DEMO_WALLETS.map((w) => {
                    const selected = w.id === identity.demoWalletId;
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => identity.setDemoWalletId(w.id)}
                        className={`cursor-pointer rounded-full border px-2.5 py-0.5 font-medium transition-colors ${
                          selected
                            ? "border-border-strong bg-card text-foreground"
                            : "border-transparent text-muted-foreground hover:bg-card hover:text-foreground"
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
              className="cursor-pointer text-xs font-medium text-muted-foreground underline hover:text-foreground"
            >
              {t(lang, "Reset demo data", "Reiniciar datos demo")}
            </button>
          </div>
        </div>
      )}

      <main
        id="main-content"
        className={`mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 ${mainClassName}`}
      >
        {children}
      </main>

      <footer className="border-t border-border py-8 text-sm text-muted-foreground">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="space-y-1">
            <p className="font-medium text-foreground">
              {t(
                lang,
                "Novate · On-chain revenue-share with buyout option",
                "Novate · Revenue-share con opción de compra en Solana"
              )}
            </p>
            <p className="text-xs">
              {t(
                lang,
                `Running on Solana ${cluster} with test USDC — not real money. Code and domains transfer off-chain upon signing.`,
                `Corre en Solana ${cluster} con USDC de prueba — no es plata real. El código y dominio se transfieren off-chain al firmar.`
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium">
            <Link
              href="/como-funciona"
              className="text-foreground underline hover:text-accent-ink"
            >
              {t(lang, "How it works", "Cómo funciona")}
            </Link>
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-foreground underline hover:text-accent-ink"
            >
              <span>GitHub</span>
              <ExternalLink size={12} strokeWidth={2} aria-hidden="true" />
            </a>
            <a
              href={getExplorerUrl(`/address/${NOVATE_PROGRAM_ID}`)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-foreground underline hover:text-accent-ink"
            >
              <span>{t(lang, "Verify on Solana", "Verificar en Solana")}</span>
              <ExternalLink size={12} strokeWidth={2} aria-hidden="true" />
            </a>
          </div>
        </div>
        <div className="mx-auto mt-6 flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 border-t border-border px-4 pt-5 text-xs sm:px-6">
          <span>
            {t(lang, "Made by", "Hecho por")}{" "}
            <a
              href={AUTHOR.site}
              target="_blank"
              rel="author noopener noreferrer"
              className="font-medium text-foreground hover:text-accent-ink"
            >
              Santino Hickethier
            </a>
          </span>
          <a href={`mailto:${AUTHOR.email}`} className="text-foreground underline hover:text-accent-ink">
            {AUTHOR.email}
          </a>
          <a href={AUTHOR.linkedin} target="_blank" rel="noopener noreferrer" className="text-foreground underline hover:text-accent-ink">
            LinkedIn
          </a>
          <a href={AUTHOR.github} target="_blank" rel="noopener noreferrer" className="text-foreground underline hover:text-accent-ink">
            GitHub
          </a>
          <a href={AUTHOR.x} target="_blank" rel="noopener noreferrer" className="text-foreground underline hover:text-accent-ink">
            X
          </a>
        </div>
      </footer>
    </div>
  );
}
