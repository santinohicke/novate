"use client";

import Link from "next/link";
import { ellipsify } from "../lib/explorer";
import {
  formatBpsPercent,
  formatDuration,
  formatUsdc,
  formulaLabel,
  projectDealState,
  statusLabel,
  type Deal,
  type DealStatus,
  type PaymentSplit,
  type PriceFormula,
} from "../lib/novate";

export function StatusBadge({ status }: { status: DealStatus }) {
  const styles: Record<DealStatus, string> = {
    Open: "border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-300",
    Active:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300",
    Bought:
      "border-purple-500/30 bg-purple-500/10 text-purple-600 dark:text-purple-300",
    Reverted:
      "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles[status]}`}
    >
      {statusLabel(status)}
    </span>
  );
}

export function FormulaBreakdown({ formula }: { formula: PriceFormula }) {
  if (formula.kind === "fixed") {
    return (
      <p className="text-sm font-medium">
        Precio fijo:{" "}
        <span className="font-mono font-semibold">
          {formatUsdc(formula.amount)} USDC
        </span>
      </p>
    );
  }

  if (formula.kind === "multiple") {
    return (
      <p className="text-sm font-medium">
        Múltiplo:{" "}
        <span className="font-mono font-semibold">x{formula.multiplier}</span>{" "}
        del ingreso mensual promedio de la racha
      </p>
    );
  }

  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-muted">
        Tabla por niveles de ingreso mensual [mín, máx):
      </p>
      <div className="overflow-hidden rounded-lg border border-border-low">
        <table className="w-full text-left text-xs">
          <thead className="bg-cream/60 text-muted">
            <tr>
              <th className="px-3 py-1.5 font-medium">Desde (incl.)</th>
              <th className="px-3 py-1.5 font-medium">Hasta (excl.)</th>
              <th className="px-3 py-1.5 text-right font-medium">Precio</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-low">
            {formula.tiers.map((tier, idx) => (
              <tr key={idx}>
                <td className="px-3 py-1.5 font-mono tabular-nums">
                  {formatUsdc(tier.min)} USDC
                </td>
                <td className="px-3 py-1.5 font-mono tabular-nums">
                  {formatUsdc(tier.max)} USDC
                </td>
                <td className="px-3 py-1.5 text-right font-mono font-semibold tabular-nums">
                  {formatUsdc(tier.price)} USDC
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SplitBreakdownCard({
  split,
  platformFeeBps,
  splitDevBps,
  title = "División exacta en la misma transacción",
}: {
  split: PaymentSplit;
  platformFeeBps: number;
  splitDevBps: number;
  title?: string;
}) {
  const splitOpBps = 10_000 - splitDevBps;

  return (
    <div className="rounded-xl border border-border-low bg-cream/40 p-4 space-y-2.5">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">
        {title}
      </p>
      <div className="space-y-1.5 text-sm">
        <div className="flex items-center justify-between">
          <span className="text-muted">Monto bruto del cobro</span>
          <span className="font-mono font-semibold tabular-nums">
            {formatUsdc(split.gross)} USDC
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-muted">
            Comisión plataforma ({formatBpsPercent(platformFeeBps)})
          </span>
          <span className="font-mono tabular-nums">
            {formatUsdc(split.fee)} USDC
          </span>
        </div>
        <div className="my-1 border-t border-border-low" />
        <div className="flex items-center justify-between">
          <span className="text-muted">
            Dev ({formatBpsPercent(splitDevBps)} del neto)
          </span>
          <span className="font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
            {formatUsdc(split.dev)} USDC
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-muted">
            Operador ({formatBpsPercent(splitOpBps)} del neto)
          </span>
          <span className="font-mono font-semibold tabular-nums text-sky-600 dark:text-sky-400">
            {formatUsdc(split.operator)} USDC
          </span>
        </div>
      </div>
      <p className="text-xs text-muted">
        El program no retiene fondos: transfiere directo a las cuentas del dev,
        del operador y de Novate.
      </p>
    </div>
  );
}

export function DealCard({ deal, nowSec }: { deal: Deal; nowSec: number }) {
  const projected = projectDealState(deal, nowSec);
  const splitOpBps = 10_000 - deal.splitDevBps;

  return (
    <article className="flex flex-col justify-between rounded-2xl border border-border-low bg-card p-5 transition hover:border-foreground/20">
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="truncate text-base font-bold tracking-tight">
                {deal.productName}
              </h3>
            </div>
            <a
              href={deal.productUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-0.5 block truncate text-xs text-muted underline-offset-2 hover:underline"
            >
              {deal.productUrl}
            </a>
          </div>
          <StatusBadge status={deal.status} />
        </div>

        <div className="grid grid-cols-2 gap-3 rounded-xl border border-border-low bg-cream/35 p-3 text-xs">
          <div>
            <p className="text-muted">Reparto del neto</p>
            <p className="mt-0.5 font-semibold tabular-nums">
              {formatBpsPercent(deal.splitDevBps)} dev /{" "}
              {formatBpsPercent(splitOpBps)} op.
            </p>
          </div>
          <div>
            <p className="text-muted">Meta por período</p>
            <p className="mt-0.5 font-mono font-semibold tabular-nums">
              {formatUsdc(deal.threshold)} USDC
            </p>
          </div>
          <div>
            <p className="text-muted">Racha</p>
            <p className="mt-0.5 font-semibold tabular-nums">
              {projected.streak} / {deal.requiredStreak} períodos
            </p>
          </div>
          <div>
            <p className="text-muted">Compra</p>
            <p className="mt-0.5 font-semibold">
              {deal.status === "Bought"
                ? "Ejecutada"
                : projected.buyoutUnlocked
                  ? "Habilitada"
                  : "Bloqueada"}
            </p>
          </div>
        </div>

        <div className="space-y-1 text-xs text-muted">
          <p>
            <span className="font-medium text-foreground">Precio:</span>{" "}
            {formulaLabel(deal.priceFormula)}
          </p>
          <p>
            <span className="font-medium text-foreground">Período:</span>{" "}
            {formatDuration(deal.periodSecs)} ·{" "}
            <span className="font-medium text-foreground">Sin ventas:</span>{" "}
            {formatDuration(deal.inactivitySecs)}
          </p>
          <p className="font-mono">
            Dev {ellipsify(deal.dev, 4)} ·{" "}
            {deal.operator ? `Op. ${ellipsify(deal.operator, 4)}` : "Sin operador"}
          </p>
        </div>

        {deal.status !== "Open" && (
          <div className="flex items-center justify-between border-t border-border-low pt-3 text-xs">
            <span className="text-muted">Facturado total</span>
            <span className="font-mono font-bold tabular-nums">
              {formatUsdc(deal.totalPaid)} USDC
            </span>
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Link
          href={`/acuerdo?id=${deal.id}`}
          className="flex-1 rounded-lg border border-border-low bg-cream/60 px-3 py-2 text-center text-xs font-semibold transition hover:bg-cream"
        >
          Ver panel
        </Link>
        {deal.status === "Open" && (
          <Link
            href={`/operar?dest=${deal.id}`}
            className="flex-1 rounded-lg bg-primary px-3 py-2 text-center text-xs font-semibold text-primary-foreground transition hover:bg-primary/90"
          >
            Aceptar acuerdo
          </Link>
        )}
        {deal.status === "Active" && (
          <Link
            href={`/checkout?id=${deal.id}`}
            className="flex-1 rounded-lg bg-primary px-3 py-2 text-center text-xs font-semibold text-primary-foreground transition hover:bg-primary/90"
          >
            Ir al checkout
          </Link>
        )}
      </div>
    </article>
  );
}
