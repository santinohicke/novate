"use client";

import { Check, ChevronDown, Search, SlidersVertical, X } from "lucide-react";
import { isListedDeal } from "../lib/novate/listing";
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
import {
  Button,
  buttonVariants,
  Card,
  CardContent,
  DealCardSkeleton,
} from "./ui";

type CategoryFilter = "ALL" | DealCategory;
type PriceTypeFilter = "ALL" | PriceFormula["kind"];
type SortMode = "newest" | "lowest-threshold";
type SectionKey = "category" | "price" | "operator" | "sort";
type ExploreView = "open" | "live";

type Option<V extends string | number> = { value: V; label: string };

const MIN_OP_OPTIONS = [0, 30, 50, 60, 75] as const;

/** Lista de opciones de una sola elección: radios nativos (teclado y lector de pantalla gratis). */
function OptionList<V extends string | number>({
  name,
  legend,
  options,
  value,
  onChange,
  onPick,
}: {
  name: string;
  legend: string;
  options: Option<V>[];
  value: V;
  onChange: (v: V) => void;
  /** Se llama al elegir con el mouse o el dedo (no con las flechas, que solo mueven la selección). */
  onPick: () => void;
}) {
  return (
    <fieldset>
      <legend className="sr-only">{legend}</legend>
      <ul className="space-y-0.5">
        {options.map((opt) => {
          const checked = opt.value === value;
          return (
            <li key={String(opt.value)}>
              <label
                onClick={(e) => {
                  // Elegir con el mouse aplica el valor acá mismo: si dependiera del cambio del radio,
                  // la lista se cerraría antes de que el navegador lo marque y el filtro no se aplicaría.
                  if (e.detail > 0) {
                    onChange(opt.value);
                    onPick();
                  }
                }}
                className={`flex min-h-11 cursor-pointer items-center justify-between gap-4 whitespace-nowrap rounded-xl px-3 text-sm transition-colors duration-150 motion-reduce:transition-none has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-[-2px] has-[:focus-visible]:outline-ring ${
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
                <Check
                  size={16}
                  strokeWidth={2.25}
                  aria-hidden="true"
                  className={`shrink-0 text-accent-ink ${checked ? "" : "invisible"}`}
                />
              </label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

/**
 * Filtro desplegable: un botón con el título (y el valor elegido si no es el de por defecto)
 * que abre una lista flotante por encima de los proyectos, del ancho de su opción más larga.
 */
function FilterDropdown({
  id,
  title,
  current,
  active,
  open,
  align = "start",
  onOpenChange,
  children,
}: {
  id: string;
  title: string;
  current: string;
  active: boolean;
  open: boolean;
  align?: "start" | "end";
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  // Clic afuera o Escape: se cierra. Escape devuelve el foco al botón.
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) onOpenChange(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      onOpenChange(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onOpenChange]);

  return (
    <div
      ref={rootRef}
      className="relative"
      onBlur={(e) => {
        // Si el foco pasa a otro elemento fuera del filtro (Tab), se cierra. Sin relatedTarget es un clic
        // en algo no enfocable (por ejemplo, una opción): de eso se ocupa el listener de pointerdown.
        const next = e.relatedTarget as Node | null;
        if (open && next && !e.currentTarget.contains(next))
          onOpenChange(false);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        id={`${id}-trigger`}
        aria-expanded={open}
        aria-controls={`${id}-panel`}
        onClick={() => onOpenChange(!open)}
        className={`inline-flex min-h-12 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full border pl-4 pr-3 text-sm font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none ${
          active
            ? "border-foreground/25 bg-accent-soft text-foreground"
            : open
              ? "border-foreground bg-card text-foreground"
              : "border-border-strong bg-card text-foreground hover:bg-surface"
        }`}
      >
        <span>{title}</span>
        {active && (
          <span className="font-normal text-muted-foreground">· {current}</span>
        )}
        <ChevronDown
          size={16}
          strokeWidth={2}
          aria-hidden="true"
          className={`shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div
          id={`${id}-panel`}
          role="group"
          aria-labelledby={`${id}-trigger`}
          className={`absolute top-full z-30 mt-2 w-max min-w-full max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-card p-1.5 shadow-[0_24px_48px_-20px_rgb(0_0_0/0.35)] ${
            align === "end" ? "right-0" : "left-0"
          }`}
        >
          {children}
        </div>
      )}
    </div>
  );
}

export function ExploreView() {
  const { deals: allDeals, isLoading, error, refresh } = useNovateDealsState();
  // Sin los acuerdos de prueba ni las copias repetidas de la demo.
  const deals = useMemo(() => allDeals.filter(isListedDeal), [allDeals]);
  const { lang } = useLanguage();

  const searchId = useId();
  const panelId = useId();
  const baseId = useId();

  const [view, setView] = useState<ExploreView>("open");
  const [search, setSearch] = useState("");

  // `?view=live` (por ejemplo, desde el total cobrado de la portada) abre directo los acuerdos en curso.
  // Se lee después de montar (la página es estática: en el build no hay URL y leerla antes rompería la hidratación).
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("view");
    if (fromUrl === "live") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sincroniza una vez con la URL al montar
      setView("live");
    }
  }, []);
  const changeView = (next: ExploreView) => {
    setView(next);
    const url = new URL(window.location.href);
    if (next === "live") url.searchParams.set("view", "live");
    else url.searchParams.delete("view");
    window.history.replaceState(null, "", url);
  };
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("ALL");
  const [priceTypeFilter, setPriceTypeFilter] =
    useState<PriceTypeFilter>("ALL");
  const [minOpPercent, setMinOpPercent] = useState<number>(0);
  const [sortBy, setSortBy] = useState<SortMode>("newest");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [openSection, setOpenSection] = useState<SectionKey | null>(null);
  // Al elegir con el mouse: se cierra la lista y el foco vuelve a su botón.
  const pickDone = (key: SectionKey) => {
    setOpenSection(null);
    document.getElementById(`${baseId}-${key}-trigger`)?.focus();
  };
  // Un solo desplegable abierto a la vez.
  const sectionProps = (key: SectionKey) => ({
    id: `${baseId}-${key}`,
    open: openSection === key,
    onOpenChange: (o: boolean) =>
      setOpenSection((s) => (o ? key : s === key ? null : s)),
  });

  const categoryOptions: Option<CategoryFilter>[] = [
    { value: "ALL", label: t(lang, "All types", "Todos los tipos") },
    ...DEAL_CATEGORIES.map((c) => ({
      value: c.value as CategoryFilter,
      label: lang === "en" ? c.labelEn : c.labelEs,
    })),
  ];
  const priceOptions: Option<PriceTypeFilter>[] = [
    { value: "ALL", label: t(lang, "Any formula", "Cualquier fórmula") },
    { value: "fixed", label: t(lang, "Fixed price", "Precio fijo") },
    { value: "tiers", label: t(lang, "Tiered", "Por niveles") },
    {
      value: "multiple",
      label: t(lang, "Revenue multiple", "Múltiplo del ingreso"),
    },
  ];
  const operatorOptions: Option<number>[] = MIN_OP_OPTIONS.map((pct) => ({
    value: pct,
    label:
      pct === 0
        ? t(lang, "Any share", "Cualquier porcentaje")
        : t(lang, `${pct}% or more`, `${pct}% o más`),
  }));
  const sortOptions: Option<SortMode>[] = [
    { value: "newest", label: t(lang, "Newest first", "Más nuevos primero") },
    {
      value: "lowest-threshold",
      label: t(lang, "Lowest monthly goal", "Meta mensual más baja"),
    },
  ];
  const labelOf = <V extends string | number>(opts: Option<V>[], v: V) =>
    opts.find((o) => o.value === v)?.label ?? "";

  // "Disponibles": solo publicaciones Abiertas. "En curso y cerrados": acuerdos Activos, Comprados o
  // Revertidos, para que cualquiera (sin wallet) pueda abrir uno real y ver su racha y sus cobros.
  const openDeals = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = deals.filter((deal) => {
      if (view === "open" ? deal.status !== "Open" : deal.status === "Open")
        return false;
      if (
        q &&
        !`${deal.productName} ${deal.description}`.toLowerCase().includes(q)
      )
        return false;
      if (categoryFilter !== "ALL" && deal.category !== categoryFilter)
        return false;
      if (
        priceTypeFilter !== "ALL" &&
        deal.priceFormula.kind !== priceTypeFilter
      )
        return false;
      if ((10_000 - deal.splitDevBps) / 100 < minOpPercent) return false;
      return true;
    });
    return [...filtered].sort((a, b) => {
      if (sortBy === "lowest-threshold" && a.threshold !== b.threshold) {
        return a.threshold < b.threshold ? -1 : 1;
      }
      return b.createdAt - a.createdAt;
    });
  }, [
    deals,
    view,
    search,
    categoryFilter,
    priceTypeFilter,
    minOpPercent,
    sortBy,
  ]);

  const totalOpenCount = useMemo(
    () => deals.filter((d) => d.status === "Open").length,
    [deals]
  );
  const totalLiveCount = deals.length - totalOpenCount;
  const totalInView = view === "open" ? totalOpenCount : totalLiveCount;

  // Filtros activos (para el contador del botón y los chips removibles). El orden no es un filtro.
  const activeFilters = [
    categoryFilter !== "ALL" && {
      key: "category",
      label: labelOf(categoryOptions, categoryFilter),
      clear: () => setCategoryFilter("ALL"),
    },
    priceTypeFilter !== "ALL" && {
      key: "price",
      label: labelOf(priceOptions, priceTypeFilter),
      clear: () => setPriceTypeFilter("ALL"),
    },
    minOpPercent > 0 && {
      key: "operator",
      label: t(
        lang,
        `Operator ${minOpPercent}%+`,
        `Operador ${minOpPercent}%+`
      ),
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

          {/* Qué mostrar: publicaciones disponibles o acuerdos en curso y cerrados */}
          <div
            role="group"
            aria-label={t(lang, "Show", "Mostrar")}
            className="inline-flex rounded-full border border-border bg-card p-1"
          >
            {(
              [
                ["open", t(lang, "Available", "Disponibles"), totalOpenCount],
                [
                  "live",
                  t(lang, "Live & closed", "En curso y cerrados"),
                  totalLiveCount,
                ],
              ] as const
            ).map(([key, label, count]) => (
              <button
                key={key}
                type="button"
                aria-pressed={view === key}
                onClick={() => changeView(key)}
                className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none ${
                  view === key
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <span>{label}</span>
                {!isLoading && (
                  <span className="tabular-nums opacity-70">{count}</span>
                )}
              </button>
            ))}
          </div>

          {/* Buscador y botón de filtros; los filtros desplegables aparecen en la fila de abajo */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative order-1 min-w-0 flex-1 basis-56">
              <label htmlFor={searchId} className="sr-only">
                {t(
                  lang,
                  "Search available projects",
                  "Buscar proyectos disponibles"
                )}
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
                  "Buscar por nombre o descripción…"
                )}
                className="min-h-12 w-full rounded-full border border-border-strong bg-card pl-11 pr-5 text-base text-foreground placeholder:text-muted-foreground/75 transition-[border-color,box-shadow] duration-150 focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring md:text-sm"
              />
            </div>

            {filtersOpen && (
              <div
                id={panelId}
                role="group"
                aria-label={t(lang, "Filters", "Filtros")}
                className="order-3 flex basis-full flex-wrap items-center gap-2"
              >
                <FilterDropdown
                  {...sectionProps("category")}
                  title={t(lang, "Type", "Tipo")}
                  current={labelOf(categoryOptions, categoryFilter)}
                  active={categoryFilter !== "ALL"}
                >
                  <OptionList
                    name={`${baseId}-category`}
                    legend={t(lang, "Product type", "Tipo de producto")}
                    options={categoryOptions}
                    value={categoryFilter}
                    onChange={setCategoryFilter}
                    onPick={() => pickDone("category")}
                  />
                </FilterDropdown>
                <FilterDropdown
                  {...sectionProps("price")}
                  title={t(lang, "Buyout price", "Precio de compra")}
                  current={labelOf(priceOptions, priceTypeFilter)}
                  active={priceTypeFilter !== "ALL"}
                >
                  <OptionList
                    name={`${baseId}-price`}
                    legend={t(
                      lang,
                      "Buyout price formula",
                      "Fórmula del precio de compra"
                    )}
                    options={priceOptions}
                    value={priceTypeFilter}
                    onChange={setPriceTypeFilter}
                    onPick={() => pickDone("price")}
                  />
                </FilterDropdown>
                <FilterDropdown
                  {...sectionProps("operator")}
                  title={t(lang, "Operator share", "Para el operador")}
                  current={labelOf(operatorOptions, minOpPercent)}
                  active={minOpPercent > 0}
                >
                  <OptionList
                    name={`${baseId}-operator`}
                    legend={t(
                      lang,
                      "Minimum operator share",
                      "Porcentaje mínimo para el operador"
                    )}
                    options={operatorOptions}
                    value={minOpPercent}
                    onChange={setMinOpPercent}
                    onPick={() => pickDone("operator")}
                  />
                </FilterDropdown>
                <FilterDropdown
                  {...sectionProps("sort")}
                  title={t(lang, "Sort by", "Orden")}
                  current={labelOf(sortOptions, sortBy)}
                  active={sortBy !== "newest"}
                  align="end"
                >
                  <OptionList
                    name={`${baseId}-sort`}
                    legend={t(lang, "Sort projects", "Ordenar proyectos")}
                    options={sortOptions}
                    value={sortBy}
                    onChange={setSortBy}
                    onPick={() => pickDone("sort")}
                  />
                </FilterDropdown>
              </div>
            )}

            <button
              type="button"
              aria-expanded={filtersOpen}
              aria-controls={panelId}
              aria-label={
                activeFilters.length > 0
                  ? t(
                      lang,
                      `Filters (${activeFilters.length} active)`,
                      `Filtros (${activeFilters.length} activos)`
                    )
                  : t(lang, "Filters", "Filtros")
              }
              onClick={() => {
                setFiltersOpen((o) => !o);
                setOpenSection(null);
              }}
              className={`relative order-2 inline-flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none ${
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

          {/* Filtros activos (removibles) + conteo */}
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground tabular-nums">
            <p aria-live="polite" className="mr-1">
              {openDeals.length}{" "}
              {view === "open"
                ? t(
                    lang,
                    openDeals.length === 1
                      ? "available project"
                      : "available projects",
                    openDeals.length === 1
                      ? "proyecto disponible"
                      : "proyectos disponibles"
                  )
                : t(
                    lang,
                    openDeals.length === 1
                      ? "live or closed deal"
                      : "live or closed deals",
                    openDeals.length === 1
                      ? "acuerdo en curso o cerrado"
                      : "acuerdos en curso o cerrados"
                  )}
            </p>
            {activeFilters.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={f.clear}
                aria-label={t(
                  lang,
                  `Remove filter: ${f.label}`,
                  `Quitar filtro: ${f.label}`
                )}
                className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-accent-soft px-3 text-xs font-semibold text-foreground transition-colors hover:border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <span>{f.label}</span>
                <X size={13} strokeWidth={2.25} aria-hidden="true" />
              </button>
            ))}
            {activeFilters.length > 1 && (
              <button
                type="button"
                onClick={clearFilters}
                className="min-h-8 cursor-pointer px-1 text-xs font-semibold text-accent-ink underline hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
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
                {totalInView === 0
                  ? view === "open"
                    ? t(
                        lang,
                        "No available projects yet. Publish the first one.",
                        "Todavía no hay proyectos disponibles. Publicá el primero."
                      )
                    : t(
                        lang,
                        "No live or closed deals yet.",
                        "Todavía no hay acuerdos en curso ni cerrados."
                      )
                  : view === "live"
                    ? t(
                        lang,
                        "No deals match your filters.",
                        "No hay acuerdos con los filtros seleccionados."
                      )
                    : t(
                        lang,
                        "No available projects match your filters.",
                        "No hay proyectos disponibles con los filtros seleccionados."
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
