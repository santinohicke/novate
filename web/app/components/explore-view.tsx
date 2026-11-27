"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { parseTransactionError } from "../lib/errors";
import { t, useLanguage } from "../lib/i18n";
import {
  DEAL_CATEGORIES,
  useActiveIdentity,
  useNovateDealsState,
  type DealCategory,
  type PriceFormula,
} from "../lib/novate";
import { ExploreDealCard } from "./deal-ui";
import { NovateShell } from "./novate-shell";

const BANNER_DISMISSED_KEY = "novate:explore-steps-dismissed";
const bannerListeners = new Set<() => void>();

function subscribeBanner(listener: () => void): () => void {
  bannerListeners.add(listener);
  return () => bannerListeners.delete(listener);
}

function getBannerDismissedSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(BANNER_DISMISSED_KEY) === "1";
}

function getServerBannerDismissedSnapshot(): boolean {
  return false;
}

type CategoryFilter = "ALL" | DealCategory;
type PriceTypeFilter = "ALL" | PriceFormula["kind"];
type SortMode = "newest" | "lowest-threshold";

const MIN_OP_OPTIONS = [0, 30, 50, 60, 75] as const;

export function ExploreView() {
  const { deals, isLoading, error, refresh } = useNovateDealsState();
  const identity = useActiveIdentity();
  const { lang } = useLanguage();

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("ALL");
  const [priceTypeFilter, setPriceTypeFilter] =
    useState<PriceTypeFilter>("ALL");
  const [minOpPercent, setMinOpPercent] = useState<number>(0);
  const [sortBy, setSortBy] = useState<SortMode>("newest");
  const bannerDismissed = useSyncExternalStore(
    subscribeBanner,
    getBannerDismissedSnapshot,
    getServerBannerDismissedSnapshot
  );

  const dismissBanner = () => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(BANNER_DISMISSED_KEY, "1");
    }
    bannerListeners.forEach((cb) => cb());
  };

  // Explorar muestra ÚNICAMENTE publicaciones Abiertas (nada de negociaciones ni otros estados).
  const openDeals = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = deals.filter((deal) => {
      if (deal.status !== "Open") return false;

      if (q) {
        const hay =
          `${deal.productName} ${deal.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (categoryFilter !== "ALL" && deal.category !== categoryFilter) {
        return false;
      }

      if (
        priceTypeFilter !== "ALL" &&
        deal.priceFormula.kind !== priceTypeFilter
      ) {
        return false;
      }

      const opPercent = (10_000 - deal.splitDevBps) / 100;
      if (opPercent < minOpPercent) {
        return false;
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === "lowest-threshold") {
        if (a.threshold !== b.threshold) {
          return a.threshold < b.threshold ? -1 : 1;
        }
      }
      return b.createdAt - a.createdAt;
    });
  }, [deals, search, categoryFilter, priceTypeFilter, minOpPercent, sortBy]);

  const hasActiveFilters =
    search.trim().length > 0 ||
    categoryFilter !== "ALL" ||
    priceTypeFilter !== "ALL" ||
    minOpPercent > 0;

  return (
    <NovateShell>
      <div className="space-y-8">
        {/* Franja de 3 pasos */}
        {!bannerDismissed && (
          <section
            aria-label={t(lang, "How Novate works", "Cómo funciona Novate")}
            className="relative rounded-2xl border border-border-low bg-card p-4 pr-10 sm:p-5 sm:pr-12"
          >
            <button
              type="button"
              onClick={dismissBanner}
              aria-label={t(lang, "Dismiss guide", "Cerrar guía")}
              className="absolute top-3 right-3 cursor-pointer rounded-lg p-1.5 text-muted transition hover:bg-cream hover:text-foreground"
            >
              <svg
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                className="h-4 w-4"
                aria-hidden="true"
              >
                <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
              </svg>
            </button>

            <div className="grid gap-4 md:grid-cols-3">
              <div className="flex items-start gap-3">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-border-low bg-cream/60 text-foreground">
                  <svg
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    className="h-4 w-4"
                    aria-hidden="true"
                  >
                    <path
                      d="M10 13V4m0 0L6.5 7.5M10 4l3.5 3.5M4 14.5v.5A1.5 1.5 0 0 0 5.5 16.5h9a1.5 1.5 0 0 0 1.5-1.5v-.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold">
                    {t(lang, "1. Publish", "1. Publicá")}
                  </p>
                  <p className="text-xs text-muted">
                    {t(
                      lang,
                      "List your side project with split, goal, and buyout rules.",
                      "Publicá tu proyecto con reparto, meta y reglas de compra."
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-border-low bg-cream/60 text-foreground">
                  <svg
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    className="h-4 w-4"
                    aria-hidden="true"
                  >
                    <path
                      d="M4.5 7.5h10.5m0 0L12.5 5m2.5 2.5L12.5 10M15.5 12.5H5m0 0L7.5 10M5 12.5L7.5 15"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold">
                    {t(lang, "2. Negotiate", "2. Negociá")}
                  </p>
                  <p className="text-xs text-muted">
                    {t(
                      lang,
                      "Operators sign as-is or send private terms offers on-chain.",
                      "Operadores firman tal cual o negocian condiciones en privado."
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-border-low bg-cream/60 text-foreground">
                  <svg
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    className="h-4 w-4"
                    aria-hidden="true"
                  >
                    <circle cx="10" cy="10" r="6.5" />
                    <path
                      d="M10 6.5v7m-2-5.25c0-.83.9-1.25 2-1.25s2 .42 2 1.25-.9 1.25-2 1.25-2 .42-2 1.25.9 1.25 2 1.25 2-.42 2-1.25"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold">
                    {t(
                      lang,
                      "3. Get paid automatically",
                      "3. Cobrá automático"
                    )}
                  </p>
                  <p className="text-xs text-muted">
                    {t(
                      lang,
                      "Every USDC payment splits on-chain to dev, operator, and fee.",
                      "Cada cobro en USDC se divide solo entre dev, operador y comisión."
                    )}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-3 border-t border-border-low pt-2.5 text-xs">
              <Link
                href="/como-funciona"
                className="font-semibold text-foreground underline underline-offset-2 hover:opacity-80"
              >
                {t(lang, "How it works →", "Cómo funciona →")}
              </Link>
            </div>
          </section>
        )}

        {/* Hero */}
        <section className="flex flex-col gap-6 rounded-2xl border border-border-low bg-card/85 p-6 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              Solana · USDC · On-chain Revenue Share
            </p>
            <h1 className="text-3xl font-black tracking-tight md:text-4xl">
              {t(
                lang,
                "Explore side projects ready to operate",
                "Explorá proyectos listos para operar"
              )}
            </h1>
            <p className="text-sm leading-relaxed text-muted">
              {t(
                lang,
                "Sign the published terms directly or open a private negotiation with the dev. Every USDC payment splits automatically on-chain.",
                "Firmá las condiciones publicadas o abrí una negociación privada con el dev. Cada cobro en USDC se reparte solo on-chain."
              )}
            </p>
            {!identity.address && (
              <p className="text-xs text-muted">
                {t(
                  lang,
                  "Connecting your wallet is your login — browse freely, then connect to publish, sign, or negotiate.",
                  "Conectar tu wallet es tu inicio de sesión: explorá libremente y conectala para publicar, firmar o negociar."
                )}
              </p>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap gap-3">
            <Link
              href="/publicar"
              className="rounded-xl bg-primary px-5 py-3 text-xs font-semibold text-primary-foreground shadow-xs transition hover:bg-primary/90"
            >
              + {t(lang, "Publish your project", "Publicar tu proyecto")}
            </Link>
          </div>
        </section>

        {/* Buscador y filtros */}
        <section className="space-y-4">
          <div className="grid gap-3 rounded-2xl border border-border-low bg-card p-4 md:grid-cols-2 lg:grid-cols-5">
            <div className="lg:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted">
                {t(lang, "Search", "Buscar")}
              </label>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t(
                  lang,
                  "Search by name or description...",
                  "Buscar por nombre o descripción..."
                )}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs outline-none transition focus:border-foreground"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted">
                {t(lang, "Category", "Categoría")}
              </label>
              <select
                value={categoryFilter === "ALL" ? "ALL" : String(categoryFilter)}
                onChange={(e) =>
                  setCategoryFilter(
                    e.target.value === "ALL"
                      ? "ALL"
                      : (Number(e.target.value) as DealCategory)
                  )
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs outline-none transition focus:border-foreground"
              >
                <option value="ALL">
                  {t(lang, "All categories", "Todas")}
                </option>
                {DEAL_CATEGORIES.map((cat) => (
                  <option key={cat.value} value={cat.value}>
                    {lang === "en" ? cat.labelEn : cat.labelEs}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted">
                {t(lang, "Buyout price", "Precio de compra")}
              </label>
              <select
                value={priceTypeFilter}
                onChange={(e) =>
                  setPriceTypeFilter(e.target.value as PriceTypeFilter)
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs outline-none transition focus:border-foreground"
              >
                <option value="ALL">{t(lang, "Any type", "Todos")}</option>
                <option value="fixed">{t(lang, "Fixed", "Fijo")}</option>
                <option value="tiers">{t(lang, "Tiered", "Niveles")}</option>
                <option value="multiple">
                  {t(lang, "Multiple", "Múltiplo")}
                </option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted">
                {t(lang, "For operator from", "Para operador desde")}
              </label>
              <select
                value={minOpPercent}
                onChange={(e) => setMinOpPercent(Number(e.target.value))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs outline-none transition focus:border-foreground"
              >
                {MIN_OP_OPTIONS.map((pct) => (
                  <option key={pct} value={pct}>
                    {pct === 0 ? t(lang, "Any %", "Cualquiera") : `${pct}%+`}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-medium text-muted">
              {openDeals.length}{" "}
              {t(
                lang,
                openDeals.length === 1 ? "open project" : "open projects",
                openDeals.length === 1
                  ? "proyecto abierto"
                  : "proyectos abiertos"
              )}
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setCategoryFilter("ALL");
                    setPriceTypeFilter("ALL");
                    setMinOpPercent(0);
                  }}
                  className="ml-2 cursor-pointer font-semibold text-foreground underline underline-offset-2"
                >
                  {t(lang, "Clear filters", "Limpiar filtros")}
                </button>
              )}
            </p>

            <div className="flex items-center gap-2">
              <label className="text-xs text-muted">
                {t(lang, "Sort:", "Ordenar:")}
              </label>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortMode)}
                className="rounded-lg border border-border-low bg-card px-2.5 py-1 text-xs font-medium outline-none"
              >
                <option value="newest">
                  {t(lang, "Newest first", "Más nuevos")}
                </option>
                <option value="lowest-threshold">
                  {t(lang, "Lowest goal", "Meta más baja")}
                </option>
              </select>

              <button
                type="button"
                onClick={() => void refresh()}
                className="cursor-pointer rounded-lg border border-border-low bg-card px-2.5 py-1 text-xs font-medium text-muted transition hover:bg-cream hover:text-foreground"
              >
                {t(lang, "Refresh", "Actualizar")}
              </button>
            </div>
          </div>

          {error != null && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-xs text-destructive">
              <span>
                {t(lang, "Could not load projects:", "No se pudieron leer las publicaciones:")}{" "}
                {parseTransactionError(error, lang)}
              </span>
              <button
                type="button"
                onClick={() => void refresh()}
                className="cursor-pointer rounded-lg border border-destructive/40 px-3 py-1 font-semibold hover:bg-destructive/10"
              >
                {t(lang, "Retry", "Reintentar")}
              </button>
            </div>
          )}

          {isLoading && deals.length === 0 ? (
            <div className="rounded-2xl border border-border-low bg-card p-10 text-center text-sm text-muted">
              {t(lang, "Loading open projects...", "Cargando proyectos abiertos...")}
            </div>
          ) : openDeals.length === 0 ? (
            <div className="space-y-3 rounded-2xl border border-border-low bg-card p-10 text-center">
              <p className="text-sm font-semibold">
                {t(
                  lang,
                  "No open projects match your filters.",
                  "No hay proyectos abiertos con los filtros seleccionados."
                )}
              </p>
              <Link
                href="/publicar"
                className="inline-block rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
              >
                {t(lang, "Publish your project", "Publicar tu proyecto")}
              </Link>
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {openDeals.map((deal) => (
                <ExploreDealCard key={deal.id} deal={deal} lang={lang} />
              ))}
            </div>
          )}
        </section>
      </div>
    </NovateShell>
  );
}
