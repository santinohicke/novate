"use client";

import {
  ArrowLeftRight,
  ArrowRight,
  CircleDollarSign,
  Plus,
  RefreshCw,
  Search,
  Upload,
  X,
} from "lucide-react";
import Link from "next/link";
import { useId, useMemo, useState, useSyncExternalStore } from "react";
import { parseTransactionError } from "../lib/errors";
import { t, useLanguage } from "../lib/i18n";
import {
  DEAL_CATEGORIES,
  useNovateDealsState,
  type DealCategory,
  type PriceFormula,
} from "../lib/novate";
import { ProjectCard } from "./home/project-card";
import { NovateShell } from "./novate-shell";
import {
  Button,
  buttonVariants,
  Card,
  CardContent,
  DealCardSkeleton,
  FilterChip,
  Select,
} from "./ui";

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
  const { lang } = useLanguage();

  const searchId = useId();
  const sortId = useId();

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

  const totalOpenCount = useMemo(
    () => deals.filter((d) => d.status === "Open").length,
    [deals]
  );

  // Explorar muestra ÚNICAMENTE publicaciones Abiertas (nada de negociaciones ni otros estados).
  const openDeals = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = deals.filter((deal) => {
      if (deal.status !== "Open") return false;

      if (q) {
        const hay = `${deal.productName} ${deal.description}`.toLowerCase();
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

  const clearFilters = () => {
    setSearch("");
    setCategoryFilter("ALL");
    setPriceTypeFilter("ALL");
    setMinOpPercent(0);
  };

  return (
    <NovateShell>
      <div className="space-y-8">
        {/* Franja de 3 pasos (pulido/intent.md) */}
        {!bannerDismissed && (
          <section
            aria-label={t(lang, "How Novate works", "Cómo funciona Novate")}
            className="relative rounded-2xl border border-border bg-card p-5 pr-12"
          >
            <button
              type="button"
              onClick={dismissBanner}
              aria-label={t(lang, "Dismiss guide", "Cerrar guía")}
              className="absolute right-2.5 top-2.5 inline-flex size-11 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface hover:text-foreground motion-reduce:transition-none"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>

            <div className="grid gap-4 md:grid-cols-3">
              <div className="flex items-start gap-3">
                <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-foreground">
                  <Upload size={16} strokeWidth={1.85} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="font-display text-sm font-semibold">
                    {t(lang, "1. Publish", "1. Publicá")}
                  </p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {t(
                      lang,
                      "List your side project with split, goal, and buyout rules.",
                      "Publicá tu proyecto con reparto, meta y reglas de compra."
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-foreground">
                  <ArrowLeftRight
                    size={16}
                    strokeWidth={1.85}
                    aria-hidden="true"
                  />
                </span>
                <div className="min-w-0">
                  <p className="font-display text-sm font-semibold">
                    {t(lang, "2. Negotiate", "2. Negociá")}
                  </p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {t(
                      lang,
                      "Operators sign as-is or send private terms offers on-chain.",
                      "Operadores firman tal cual o negocian condiciones en privado."
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-foreground">
                  <CircleDollarSign
                    size={16}
                    strokeWidth={1.85}
                    aria-hidden="true"
                  />
                </span>
                <div className="min-w-0">
                  <p className="font-display text-sm font-semibold">
                    {t(lang, "3. Get paid automatically", "3. Cobrá automático")}
                  </p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {t(
                      lang,
                      "Every USDC payment splits on-chain to dev, operator, and fee.",
                      "Cada cobro en USDC se divide solo entre dev, operador y comisión."
                    )}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 border-t border-border pt-3 text-xs">
              <Link
                href="/como-funciona"
                className="inline-flex items-center gap-1 font-semibold text-accent-ink underline hover:opacity-80"
              >
                <span>{t(lang, "How it works", "Cómo funciona")}</span>
                <ArrowRight size={13} strokeWidth={2} aria-hidden="true" />
              </Link>
            </div>
          </section>
        )}

        {/* Encabezado + Buscador en cápsula */}
        <section className="space-y-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-1.5">
              <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
                {t(lang, "Explore projects", "Explorar proyectos")}
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
                {t(
                  lang,
                  "Sign the published terms or negotiate privately on-chain. Every USDC sale splits automatically.",
                  "Firmá las condiciones publicadas o abrí una negociación privada on-chain. Cada cobro en USDC se reparte solo."
                )}
              </p>
            </div>

            <Link
              href="/publicar"
              className={buttonVariants({ variant: "primary", size: "md" })}
            >
              <Plus size={16} strokeWidth={2} aria-hidden="true" />
              <span>
                {t(lang, "Publish your project", "Publicar tu proyecto")}
              </span>
            </Link>
          </div>

          {/* Buscador grande en cápsula */}
          <div className="relative">
            <label htmlFor={searchId} className="sr-only">
              {t(lang, "Search open projects", "Buscar proyectos abiertos")}
            </label>
            <Search
              size={18}
              strokeWidth={1.9}
              aria-hidden="true"
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <input
              id={searchId}
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t(
                lang,
                "Search by project name or description…",
                "Buscar por nombre o descripción del proyecto…"
              )}
              className="min-h-12 w-full rounded-full border border-border-strong bg-card pl-11 pr-5 text-base text-foreground placeholder:text-muted-foreground/75 transition-[border-color,box-shadow] duration-150 focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring md:text-sm"
            />
          </div>

          {/* Filtros como chips seleccionables + orden a la derecha */}
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
              <div
                role="group"
                aria-label={t(lang, "Category filter", "Filtrar por categoría")}
                className="flex flex-wrap items-center gap-1.5"
              >
                <FilterChip
                  active={categoryFilter === "ALL"}
                  onClick={() => setCategoryFilter("ALL")}
                >
                  {t(lang, "All categories", "Todas")}
                </FilterChip>
                {DEAL_CATEGORIES.map((cat) => (
                  <FilterChip
                    key={cat.value}
                    active={categoryFilter === cat.value}
                    onClick={() =>
                      setCategoryFilter(
                        categoryFilter === cat.value ? "ALL" : cat.value
                      )
                    }
                  >
                    {lang === "en" ? cat.labelEn : cat.labelEs}
                  </FilterChip>
                ))}
              </div>

              <div
                role="group"
                aria-label={t(
                  lang,
                  "Buyout price formula filter",
                  "Filtrar por tipo de compra"
                )}
                className="flex flex-wrap items-center gap-1.5"
              >
                {(
                  [
                    { value: "ALL", label: t(lang, "Any price", "Cualquier compra") },
                    { value: "fixed", label: t(lang, "Fixed", "Fijo") },
                    { value: "tiers", label: t(lang, "Tiered", "Por niveles") },
                    { value: "multiple", label: t(lang, "Multiple", "Múltiplo") },
                  ] as const
                ).map((opt) => (
                  <FilterChip
                    key={opt.value}
                    active={priceTypeFilter === opt.value}
                    onClick={() =>
                      setPriceTypeFilter(
                        priceTypeFilter === opt.value ? "ALL" : opt.value
                      )
                    }
                  >
                    {opt.label}
                  </FilterChip>
                ))}
              </div>

              <div
                role="group"
                aria-label={t(
                  lang,
                  "Minimum operator share",
                  "Porcentaje mínimo para el operador"
                )}
                className="flex flex-wrap items-center gap-1.5"
              >
                {MIN_OP_OPTIONS.map((pct) => (
                  <FilterChip
                    key={pct}
                    active={minOpPercent === pct}
                    onClick={() =>
                      setMinOpPercent(minOpPercent === pct ? 0 : pct)
                    }
                  >
                    {pct === 0
                      ? t(lang, "Any operator %", "Cualquier % operador")
                      : t(
                          lang,
                          `Operator ${pct}%+`,
                          `Operador desde ${pct}%`
                        )}
                  </FilterChip>
                ))}
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <label
                htmlFor={sortId}
                className="text-xs font-medium text-muted-foreground"
              >
                {t(lang, "Sort", "Orden")}
              </label>
              <Select
                id={sortId}
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortMode)}
                className="w-auto min-w-40 rounded-full px-4 py-1.5"
              >
                <option value="newest">
                  {t(lang, "Newest first", "Más nuevos")}
                </option>
                <option value="lowest-threshold">
                  {t(lang, "Lowest goal", "Meta más baja")}
                </option>
              </Select>

              <Button
                variant="secondary"
                size="sm"
                onClick={() => void refresh()}
                aria-label={t(lang, "Refresh projects", "Actualizar proyectos")}
              >
                <RefreshCw size={14} strokeWidth={2} aria-hidden="true" />
                <span>{t(lang, "Refresh", "Actualizar")}</span>
              </Button>
            </div>
          </div>

          {/* Conteo + limpiar */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground tabular-nums">
            <p>
              {openDeals.length}{" "}
              {t(
                lang,
                openDeals.length === 1 ? "open project" : "open projects",
                openDeals.length === 1
                  ? "proyecto abierto"
                  : "proyectos abiertos"
              )}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="min-h-9 cursor-pointer font-semibold text-accent-ink underline hover:opacity-80"
              >
                {t(lang, "Clear filters", "Limpiar filtros")}
              </button>
            )}
          </div>
        </section>

        {/* Error */}
        {error != null && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-status-danger-border bg-status-danger-bg p-4 text-sm text-status-danger-fg"
          >
            <span>
              {t(
                lang,
                "Could not load projects:",
                "No se pudieron leer las publicaciones:"
              )}{" "}
              {parseTransactionError(error, lang)}
            </span>
            <Button
              variant="outline-destructive"
              size="sm"
              onClick={() => void refresh()}
            >
              {t(lang, "Retry", "Reintentar")}
            </Button>
          </div>
        )}

        {/* Resultados / Esqueletos / Vacío */}
        {isLoading && deals.length === 0 ? (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <DealCardSkeleton key={idx} />
            ))}
          </div>
        ) : openDeals.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
              <p className="font-display text-lg font-semibold text-foreground">
                {totalOpenCount === 0
                  ? t(
                      lang,
                      "No open projects yet. Publish the first one.",
                      "Todavía no hay proyectos abiertos. Publicá el primero."
                    )
                  : t(
                      lang,
                      "No open projects match your filters.",
                      "No hay proyectos abiertos con los filtros seleccionados."
                    )}
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                {hasActiveFilters && (
                  <Button variant="secondary" onClick={clearFilters}>
                    {t(lang, "Clear filters", "Limpiar filtros")}
                  </Button>
                )}
                <Link
                  href="/publicar"
                  className={buttonVariants({ variant: "primary", size: "md" })}
                >
                  {t(lang, "Publish your project", "Publicar tu proyecto")}
                </Link>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {openDeals.map((deal) => (
              <ProjectCard key={deal.id} deal={deal} lang={lang} />
            ))}
          </div>
        )}
      </div>
    </NovateShell>
  );
}
