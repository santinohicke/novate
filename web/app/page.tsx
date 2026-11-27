"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { DealCard } from "./components/deal-ui";
import { NovateShell } from "./components/novate-shell";
import { parseTransactionError } from "./lib/errors";
import {
  formatUsdc,
  useActiveIdentity,
  useNovateDealsState,
  useNowSeconds,
  type DealStatus,
} from "./lib/novate";

type FilterStatus = "ALL" | DealStatus;

const FILTERS: { value: FilterStatus; label: string }[] = [
  { value: "ALL", label: "Todos" },
  { value: "Open", label: "Abiertos" },
  { value: "Active", label: "Activos" },
  { value: "Bought", label: "Comprados" },
  { value: "Reverted", label: "Revertidos" },
];

export default function HomePage() {
  const { deals, isLoading, error, refresh } = useNovateDealsState();
  const nowSec = useNowSeconds();
  const identity = useActiveIdentity();

  const [statusFilter, setStatusFilter] = useState<FilterStatus>("ALL");
  const [onlyMine, setOnlyMine] = useState(false);

  const stats = useMemo(() => {
    let open = 0;
    let active = 0;
    let bought = 0;
    let volume = 0n;
    for (const d of deals) {
      if (d.status === "Open") open += 1;
      if (d.status === "Active") active += 1;
      if (d.status === "Bought") bought += 1;
      volume += d.totalPaid;
    }
    return { total: deals.length, open, active, bought, volume };
  }, [deals]);

  const filteredDeals = useMemo(() => {
    return deals.filter((deal) => {
      if (statusFilter !== "ALL" && deal.status !== statusFilter) {
        return false;
      }
      if (onlyMine && identity.address) {
        const isMine =
          deal.dev === identity.address || deal.operator === identity.address;
        if (!isMine) return false;
      }
      return true;
    });
  }, [deals, statusFilter, onlyMine, identity.address]);

  return (
    <NovateShell>
      <div className="space-y-8">
        {/* Hero */}
        <section className="flex flex-col gap-6 rounded-2xl border border-border-low bg-card/85 p-6 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              Solana · USDC · Reglas on-chain
            </p>
            <h1 className="text-3xl font-black tracking-tight md:text-4xl">
              Acuerdos de revenue-share con opción de compra
            </h1>
            <p className="text-sm leading-relaxed text-muted">
              Un dev publica su side project con reglas inmutables. Un operador
              toma la licencia comercial sin capital inicial: cada cobro en USDC
              se divide en la misma transacción, la racha habilita la compra y
              la inactividad devuelve el producto al dev.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap gap-3">
            <Link
              href="/crear"
              className="rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground shadow-xs transition hover:bg-primary/90"
            >
              + Publicar acuerdo (Dev)
            </Link>
            <Link
              href="/operar"
              className="rounded-xl border border-border-low bg-cream/60 px-4 py-2.5 text-xs font-semibold transition hover:bg-cream"
            >
              Ver abiertos ({stats.open})
            </Link>
          </div>
        </section>

        {/* Métricas resumen */}
        <section className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <div className="rounded-2xl border border-border-low bg-card p-4">
            <p className="text-xs text-muted">Acuerdos abiertos</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
              {stats.open}
            </p>
          </div>
          <div className="rounded-2xl border border-border-low bg-card p-4">
            <p className="text-xs text-muted">Acuerdos activos</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
              {stats.active}
            </p>
          </div>
          <div className="rounded-2xl border border-border-low bg-card p-4">
            <p className="text-xs text-muted">Comprados</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
              {stats.bought}
            </p>
          </div>
          <div className="rounded-2xl border border-border-low bg-card p-4">
            <p className="text-xs text-muted">Facturación acumulada</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
              {formatUsdc(stats.volume)}{" "}
              <span className="text-xs font-normal text-muted">USDC</span>
            </p>
          </div>
        </section>

        {/* Filtros y grilla */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {FILTERS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => setStatusFilter(f.value)}
                  className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    statusFilter === f.value
                      ? "border-foreground/20 bg-primary text-primary-foreground"
                      : "border-border-low bg-card text-muted hover:bg-cream hover:text-foreground"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-muted">
                <input
                  type="checkbox"
                  checked={onlyMine}
                  disabled={!identity.address}
                  onChange={(e) => setOnlyMine(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-border disabled:opacity-40"
                />
                Solo mis acuerdos ({identity.roleLabel})
              </label>

              <button
                type="button"
                onClick={() => void refresh()}
                className="cursor-pointer rounded-lg border border-border-low bg-card px-2.5 py-1 text-xs font-medium text-muted transition hover:bg-cream hover:text-foreground"
              >
                Actualizar
              </button>
            </div>
          </div>

          {error != null && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-xs text-destructive">
              <span>
                No se pudieron leer los acuerdos del RPC:{" "}
                {parseTransactionError(error)}
              </span>
              <button
                type="button"
                onClick={() => void refresh()}
                className="cursor-pointer rounded-lg border border-destructive/40 px-3 py-1 font-semibold hover:bg-destructive/10"
              >
                Reintentar
              </button>
            </div>
          )}

          {isLoading && deals.length === 0 ? (
            <div className="rounded-2xl border border-border-low bg-card p-10 text-center text-sm text-muted">
              Cargando acuerdos on-chain...
            </div>
          ) : filteredDeals.length === 0 ? (
            <div className="rounded-2xl border border-border-low bg-card p-10 text-center">
              <p className="text-sm font-semibold">
                No hay acuerdos con los filtros seleccionados.
              </p>
              <p className="mt-1 text-xs text-muted">
                Cambiá el filtro o publicá un nuevo acuerdo como dev.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredDeals.map((deal) => (
                <DealCard key={deal.id} deal={deal} nowSec={nowSec} />
              ))}
            </div>
          )}
        </section>
      </div>
    </NovateShell>
  );
}
