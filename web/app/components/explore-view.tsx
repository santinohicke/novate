"use client";

import { Check, ChevronDown, Search, SlidersVertical, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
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
import { Button, buttonVariants, Card, CardContent, DealCardSkeleton } from "./ui";

type CategoryFilter = "ALL" | DealCategory;
type PriceTypeFilter = "ALL" | PriceFormula["kind"];
type SortMode = "newest" | "lowest-threshold";
type SectionKey = "category" | "price" | "operator" | "sort";

type Option<V extends string | number> = { value: V; label: string };

const MIN_OP_OPTIONS = [0, 30, 50, 60, 75] as const;

/** Lista de opciones de una sola elección: radios nativos (teclado y lector de pantalla gratis). */
function OptionList<V extends string | number>({
  name,
  legend,
  options,
  value,
  onChange,
}: {
  name: string;
  legend: string;
  options: Option<V>[];
  value: V;
  onChange: (v: V) => void;
}) {
  return (
    <fieldset className="px-2 pb-2">
      <legend className="sr-only">{legend}</legend>
      <ul className="space-y-0.5">
        {options.map((opt) => {
          const checked = opt.value === value;
          return (
            <li key={String(opt.value)}>
              <label
                className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl px-3 text-sm transition-colors duration-150 motion-reduce:transition-none has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-[-2px] has-[:focus-visible]:outline-ring ${
                  checked
                    ? "bg-accent-soft font-semibold text-foreground"
                    : "text-muted-foreground hover:bg-surface hover:text-foreground"
                }`}
              >
                <input
                  type="radio"
                  name={name}
                  className="sr-only"
                  checked={checked}
                  onChange={() => onChange(opt.value)}
                />
                <span>{opt.label}</span>
                {checked && (
                  <Check size={16} strokeWidth={2.25} aria-hidden="true" className="shrink-0 text-accent-ink" />
                )}
              </label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

/** Solapa desplegable: título + valor actual; al abrir muestra la lista. */
function FilterSection({
  id,
  title,
  current,
  open,
  onToggle,
  children,
}: {
  id: string;
  title: string;
  current: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="border-b border-border last:border-b-0">
      <h3>
        <button
          type="button"
          id={`${id}-trigger`}
          aria-expanded={open}
          aria-controls={`${id}-panel`}
          onClick={onToggle}
          className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 px-5 text-left transition-colors duration-150 hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring motion-reduce:transition-none"
        >
          <span className="font-display text-base font-semibold text-foreground">{title}</span>
          <span className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
            <span className="truncate">{current}</span>
            <ChevronDown
              size={18}
              strokeWidth={2}
              aria-hidden="true"
              className={`shrink-0 transition-transform duration-200 motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
            />
          </span>
        </button>
      </h3>
      <div id={`${id}-panel`} role="region" aria-labelledby={`${id}-trigger`} hidden={!open}>
        {children}
      </div>
    </div>
  );
}

export function ExploreView() {
  const { deals, isLoading, error, refresh } = useNovateDealsState();
  const { lang } = useLanguage();

  const searchId = useId();
  const panelId = useId();
  const baseId = useId();
  const filterButtonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("ALL");
  const [priceTypeFilter, setPriceTypeFilter] = useState<PriceTypeFilter>("ALL");
  const [minOpPercent, setMinOpPercent] = useState<number>(0);
  const [sortBy, setSortBy] = useState<SortMode>("newest");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [openSection, setOpenSection] = useState<SectionKey | null>(null);

  const categoryOptions: Option<CategoryFilter>[] = [
    { value: "ALL", label: t(lang, "All types", "Todos los tipos") },
    ...DEAL_CATEGORIES.map((c) => ({ value: c.value as CategoryFilter, label: lang === "en" ? c.labelEn : c.labelEs })),
  ];
  const priceOptions: Option<PriceTypeFilter>[] = [
    { value: "ALL", label: t(lang, "Any formula", "Cualquier fórmula") },
    { value: "fixed", label: t(lang, "Fixed price", "Precio fijo") },
    { value: "tiers", label: t(lang, "Tiered", "Por niveles") },
    { value: "multiple", label: t(lang, "Revenue multiple", "Múltiplo del ingreso") },
  ];
  const operatorOptions: Option<number>[] = MIN_OP_OPTIONS.map((pct) => ({
    value: pct,
    label: pct === 0 ? t(lang, "Any share", "Cualquier porcentaje") : t(lang, `${pct}% or more`, `${pct}% o más`),
  }));
  const sortOptions: Option<SortMode>[] = [
    { value: "newest", label: t(lang, "Newest first", "Más nuevos primero") },
    { value: "lowest-threshold", label: t(lang, "Lowest monthly goal", "Meta mensual más baja") },
  ];
  const labelOf = <V extends string | number>(opts: Option<V>[], v: V) => opts.find((o) => o.value === v)?.label ?? "";

  // Explorar muestra ÚNICAMENTE publicaciones Abiertas (nada de negociaciones ni otros estados).
  const openDeals = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = deals.filter((deal) => {
      if (deal.status !== "Open") return false;
      if (q && !`${deal.productName} ${deal.description}`.toLowerCase().includes(q)) return false;
      if (categoryFilter !== "ALL" && deal.category !== categoryFilter) return false;
      if (priceTypeFilter !== "ALL" && deal.priceFormula.kind !== priceTypeFilter) return false;
      if ((10_000 - deal.splitDevBps) / 100 < minOpPercent) return false;
      return true;
    });
    return [...filtered].sort((a, b) => {
      if (sortBy === "lowest-threshold" && a.threshold !== b.threshold) {
        return a.threshold < b.threshold ? -1 : 1;
      }
      return b.createdAt - a.createdAt;
    });
  }, [deals, search, categoryFilter, priceTypeFilter, minOpPercent, sortBy]);

  const totalOpenCount = useMemo(() => deals.filter((d) => d.status === "Open").length, [deals]);

  // Filtros activos (para el contador del botón y los chips removibles). El orden no es un filtro.
  const activeFilters = [
    categoryFilter !== "ALL" && { key: "category", label: labelOf(categoryOptions, categoryFilter), clear: () => setCategoryFilter("ALL") },
    priceTypeFilter !== "ALL" && { key: "price", label: labelOf(priceOptions, priceTypeFilter), clear: () => setPriceTypeFilter("ALL") },
    minOpPercent > 0 && {
      key: "operator",
      label: t(lang, `Operator ${minOpPercent}%+`, `Operador ${minOpPercent}%+`),
      clear: () => setMinOpPercent(0),
    },
  ].filter(Boolean) as { key: string; label: string; clear: () => void }[];

  const hasActiveFilters = activeFilters.length > 0 || search.trim().length > 0;

  const clearFilters = () => {
    setSearch("");
    setCategoryFilter("ALL");
    setPriceTypeFilter("ALL");
    setMinOpPercent(0);
  };

  const closePanel = (returnFocus = true) => {
    setFiltersOpen(false);
    if (returnFocus) filterButtonRef.current?.focus();
  };

  // Escape cierra el panel y devuelve el foco al botón de filtros.
  useEffect(() => {
    if (!filtersOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closePanel();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [filtersOpen]);

  const toggleSection = (key: SectionKey) => setOpenSection((s) => (s === key ? null : key));

  return (
    <NovateShell>
      <div className="space-y-8">
        <section className="space-y-5">
          <div className="space-y-1.5">
            <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
              {t(lang, "Explore projects", "Explorar proyectos")}
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              {t(
                lang,
                "Sign the published terms or negotiate privately on-chain. Every USDC sale splits automatically.",
                "Firmá las condiciones publicadas o abrí una negociación privada on-chain. Cada cobro en USDC se reparte solo."
              )}
            </p>
          </div>

          {/* Buscador + botón de filtros */}
          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <label htmlFor={searchId} className="sr-only">
                {t(lang, "Search available projects", "Buscar proyectos disponibles")}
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
                placeholder={t(lang, "Search by project name or description…", "Buscar por nombre o descripción…")}
                className="min-h-12 w-full rounded-full border border-border-strong bg-card pl-11 pr-5 text-base text-foreground placeholder:text-muted-foreground/75 transition-[border-color,box-shadow] duration-150 focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring md:text-sm"
              />
            </div>

            <button
              ref={filterButtonRef}
              type="button"
              aria-expanded={filtersOpen}
              aria-controls={panelId}
              aria-label={
                activeFilters.length > 0
                  ? t(lang, `Filters (${activeFilters.length} active)`, `Filtros (${activeFilters.length} activos)`)
                  : t(lang, "Filters", "Filtros")
              }
              onClick={() => (filtersOpen ? closePanel(false) : setFiltersOpen(true))}
              className={`relative inline-flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none ${
                filtersOpen
                  ? "border-foreground bg-foreground text-background"
                  : "border-border-strong bg-card text-foreground hover:bg-surface"
              }`}
            >
              <SlidersVertical size={20} strokeWidth={1.9} aria-hidden="true" />
              {activeFilters.length > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -right-0.5 -top-0.5 inline-flex size-5 items-center justify-center rounded-full bg-accent text-[11px] font-bold text-accent-foreground ring-2 ring-background"
                >
                  {activeFilters.length}
                </span>
              )}
            </button>
          </div>

          {/* Panel de filtros: solapas desplegables con listas de una sola elección */}
          {filtersOpen && (
            <div
              id={panelId}
              ref={panelRef}
              role="region"
              aria-label={t(lang, "Filters", "Filtros")}
              className="overflow-hidden rounded-2xl border border-border bg-card"
            >
              <FilterSection
                id={`${baseId}-category`}
                title={t(lang, "Type", "Tipo")}
                current={labelOf(categoryOptions, categoryFilter)}
                open={openSection === "category"}
                onToggle={() => toggleSection("category")}
              >
                <OptionList
                  name={`${baseId}-category`}
                  legend={t(lang, "Product type", "Tipo de producto")}
                  options={categoryOptions}
                  value={categoryFilter}
                  onChange={setCategoryFilter}
                />
              </FilterSection>
              <FilterSection
                id={`${baseId}-price`}
                title={t(lang, "Buyout price", "Precio de compra")}
                current={labelOf(priceOptions, priceTypeFilter)}
                open={openSection === "price"}
                onToggle={() => toggleSection("price")}
              >
                <OptionList
                  name={`${baseId}-price`}
                  legend={t(lang, "Buyout price formula", "Fórmula del precio de compra")}
                  options={priceOptions}
                  value={priceTypeFilter}
                  onChange={setPriceTypeFilter}
                />
              </FilterSection>
              <FilterSection
                id={`${baseId}-operator`}
                title={t(lang, "Operator share", "Para el operador")}
                current={labelOf(operatorOptions, minOpPercent)}
                open={openSection === "operator"}
                onToggle={() => toggleSection("operator")}
              >
                <OptionList
                  name={`${baseId}-operator`}
                  legend={t(lang, "Minimum operator share", "Porcentaje mínimo para el operador")}
                  options={operatorOptions}
                  value={minOpPercent}
                  onChange={setMinOpPercent}
                />
              </FilterSection>
              <FilterSection
                id={`${baseId}-sort`}
                title={t(lang, "Sort by", "Orden")}
                current={labelOf(sortOptions, sortBy)}
                open={openSection === "sort"}
                onToggle={() => toggleSection("sort")}
              >
                <OptionList
                  name={`${baseId}-sort`}
                  legend={t(lang, "Sort projects", "Ordenar proyectos")}
                  options={sortOptions}
                  value={sortBy}
                  onChange={setSortBy}
                />
              </FilterSection>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-surface px-5 py-3">
                <button
                  type="button"
                  onClick={clearFilters}
                  disabled={activeFilters.length === 0}
                  className="min-h-11 cursor-pointer text-sm font-semibold text-accent-ink underline hover:opacity-80 disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline"
                >
                  {t(lang, "Clear filters", "Limpiar filtros")}
                </button>
                <Button onClick={() => closePanel()}>
                  {t(
                    lang,
                    `Show ${openDeals.length} ${openDeals.length === 1 ? "project" : "projects"}`,
                    `Ver ${openDeals.length} ${openDeals.length === 1 ? "proyecto" : "proyectos"}`
                  )}
                </Button>
              </div>
            </div>
          )}

          {/* Filtros activos (removibles) + conteo */}
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground tabular-nums">
            <p aria-live="polite" className="mr-1">
              {openDeals.length}{" "}
              {t(
                lang,
                openDeals.length === 1 ? "available project" : "available projects",
                openDeals.length === 1 ? "proyecto disponible" : "proyectos disponibles"
              )}
            </p>
            {activeFilters.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={f.clear}
                aria-label={t(lang, `Remove filter: ${f.label}`, `Quitar filtro: ${f.label}`)}
                className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-accent-soft px-3 text-xs font-semibold text-foreground transition-colors hover:border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <span>{f.label}</span>
                <X size={13} strokeWidth={2.25} aria-hidden="true" />
              </button>
            ))}
          </div>
        </section>

        {/* Error */}
        {error != null && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-status-danger-border bg-status-danger-bg p-4 text-sm text-status-danger-fg"
          >
            <span>
              {t(lang, "Could not load projects:", "No se pudieron leer las publicaciones:")}{" "}
              {parseTransactionError(error, lang)}
            </span>
            <Button variant="outline-destructive" size="sm" onClick={() => void refresh()}>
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
                  ? t(lang, "No available projects yet. Publish the first one.", "Todavía no hay proyectos disponibles. Publicá el primero.")
                  : t(lang, "No available projects match your filters.", "No hay proyectos disponibles con los filtros seleccionados.")}
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                {hasActiveFilters && (
                  <Button variant="secondary" onClick={clearFilters}>
                    {t(lang, "Clear filters", "Limpiar filtros")}
                  </Button>
                )}
                <Link href="/publicar" className={buttonVariants({ variant: "primary", size: "md" })}>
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
