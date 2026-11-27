"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useState } from "react";
import { toast } from "sonner";
import { useCluster } from "../components/cluster-context";
import { FormulaBreakdown, StatusBadge } from "../components/deal-ui";
import { NovateShell } from "../components/novate-shell";
import { parseTransactionError } from "../lib/errors";
import { ellipsify } from "../lib/explorer";
import {
  DEMO_WALLETS,
  IS_MOCK_MODE,
  calculateBuyout,
  formatBpsPercent,
  formatDuration,
  formatUsdc,
  projectDealState,
  useActiveIdentity,
  useNovateClient,
  useNovateDealState,
  useNowSeconds,
} from "../lib/novate";

export default function DealPanelPage() {
  return (
    <Suspense fallback={null}>
      <DealPanelPageContent />
    </Suspense>
  );
}

function DealPanelPageContent() {
  const id = useSearchParams().get("id") ?? "";
  const { deal, isLoading, error, refresh } = useNovateDealState(id);
  const nowSec = useNowSeconds();
  const identity = useActiveIdentity();
  const client = useNovateClient();
  const { getExplorerUrl } = useCluster();

  const [busyAction, setBusyAction] = useState<
    "accept" | "buyout" | "revert" | null
  >(null);
  const [copiedCheckout, setCopiedCheckout] = useState(false);

  if (isLoading && !deal) {
    return (
      <NovateShell>
        <div className="rounded-2xl border border-border-low bg-card p-8 text-center text-sm text-muted">
          Cargando panel del acuerdo...
        </div>
      </NovateShell>
    );
  }

  if (!deal) {
    return (
      <NovateShell>
        <div className="space-y-3 rounded-2xl border border-border-low bg-card p-8 text-center">
          <h1 className="text-lg font-bold">Acuerdo no encontrado</h1>
          {error != null && (
            <p className="text-xs text-destructive">
              {parseTransactionError(error)}
            </p>
          )}
          <Link
            href="/"
            className="inline-block rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
          >
            Volver al panel
          </Link>
        </div>
      </NovateShell>
    );
  }

  const projected = projectDealState(deal, nowSec);
  const buyoutCalc = calculateBuyout(deal, projected.monthlyRevenue);
  const splitOpBps = 10_000 - deal.splitDevBps;

  const isOperator =
    identity.address != null &&
    deal.operator != null &&
    identity.address === deal.operator;

  const currentPeriodPct =
    deal.threshold > 0n
      ? Math.min(
          100,
          Number((projected.currentPeriodRevenue * 100n) / deal.threshold)
        )
      : 100;

  const handleCopyCheckout = async () => {
    const url = `${window.location.origin}/checkout?id=${deal.id}`;
    await navigator.clipboard.writeText(url);
    setCopiedCheckout(true);
    setTimeout(() => setCopiedCheckout(false), 2000);
  };

  const explorerDescription = (signature: string) =>
    !IS_MOCK_MODE ? (
      <a
        href={getExplorerUrl(`/tx/${signature}`)}
        target="_blank"
        rel="noopener noreferrer"
        className="underline"
      >
        Ver transacción en Explorer
      </a>
    ) : undefined;

  const handleAccept = async () => {
    if (!identity.address) {
      toast.error("Conectá tu wallet para aceptar el acuerdo.");
      return;
    }
    setBusyAction("accept");
    try {
      const res = await client.acceptDeal(deal.id, identity.address);
      toast.success("Acuerdo aceptado. Licencia asignada.", {
        description: explorerDescription(res.signature),
      });
    } catch (err) {
      toast.error(parseTransactionError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleBuyout = async () => {
    if (!identity.address) {
      toast.error("Conectá la wallet del operador titular.");
      return;
    }
    setBusyAction("buyout");
    try {
      const res = await client.buyoutDeal(deal.id, identity.address);
      toast.success(
        `Compra completada por ${formatUsdc(res.buyout.price)} USDC. Acuerdo cerrado.`,
        {
          description: explorerDescription(res.signature),
        }
      );
    } catch (err) {
      toast.error(parseTransactionError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleRevert = async () => {
    if (!identity.address) {
      toast.error("Conectá tu wallet para revertir el acuerdo.");
      return;
    }
    setBusyAction("revert");
    try {
      const res = await client.revertDeal(deal.id, identity.address);
      toast.success("Acuerdo revertido por falta de ventas.", {
        description: explorerDescription(res.signature),
      });
    } catch (err) {
      toast.error(parseTransactionError(err));
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <NovateShell>
      <div className="space-y-6">
        {/* Cabecera del acuerdo */}
        <section className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-border-low bg-card p-6">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-black tracking-tight md:text-3xl">
                {deal.productName}
              </h1>
              <StatusBadge status={deal.status} />
              {projected.buyoutUnlocked && deal.status === "Active" && (
                <span className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-300">
                  Compra habilitada
                </span>
              )}
            </div>
            <a
              href={deal.productUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="block text-sm text-muted underline underline-offset-2 hover:text-foreground"
            >
              {deal.productUrl}
            </a>
            <p className="font-mono text-xs text-muted">
              Acuerdo #{deal.dealId.toString()} · {ellipsify(deal.id, 8)}
              {!IS_MOCK_MODE && (
                <>
                  {" "}
                  ·{" "}
                  <a
                    href={getExplorerUrl(`/address/${deal.id}`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline underline-offset-2 hover:text-foreground"
                  >
                    Ver en Explorer
                  </a>
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void refresh()}
              className="cursor-pointer rounded-xl border border-border-low bg-card px-3.5 py-2.5 text-xs font-semibold transition hover:bg-cream"
            >
              Actualizar
            </button>

            {deal.status === "Open" && (
              <button
                type="button"
                disabled={busyAction !== null || !identity.address}
                onClick={handleAccept}
                className="cursor-pointer rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:pointer-events-none disabled:opacity-50"
              >
                {busyAction === "accept"
                  ? "Aceptando..."
                  : !identity.address
                    ? "Conectá wallet para aceptar"
                    : "Aceptar acuerdo (Operador)"}
              </button>
            )}

            {deal.status === "Active" && (
              <>
                <button
                  type="button"
                  onClick={handleCopyCheckout}
                  className="cursor-pointer rounded-xl border border-border-low bg-cream/60 px-3.5 py-2.5 text-xs font-semibold transition hover:bg-cream"
                >
                  {copiedCheckout ? "Link copiado" : "Copiar link checkout"}
                </button>
                <Link
                  href={`/checkout?id=${deal.id}`}
                  className="rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground transition hover:bg-primary/90"
                >
                  Abrir checkout cliente →
                </Link>
              </>
            )}
          </div>
        </section>

        {/* Lo cobrado por cada parte (P14) */}
        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-border-low bg-card p-4">
            <p className="text-xs text-muted">Total facturado (cobros)</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
              {formatUsdc(deal.totalPaid)}{" "}
              <span className="text-xs font-normal text-muted">USDC</span>
            </p>
          </div>
          <div className="rounded-2xl border border-border-low bg-card p-4">
            <p className="text-xs text-muted">Dev cobrado (total)</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              {formatUsdc(deal.totalDev)}{" "}
              <span className="text-xs font-normal text-muted">USDC</span>
            </p>
          </div>
          <div className="rounded-2xl border border-border-low bg-card p-4">
            <p className="text-xs text-muted">Operador cobrado (total)</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-sky-600 dark:text-sky-400">
              {formatUsdc(deal.totalOperator)}{" "}
              <span className="text-xs font-normal text-muted">USDC</span>
            </p>
          </div>
          <div className="rounded-2xl border border-border-low bg-card p-4">
            <p className="text-xs text-muted">
              Plataforma ({formatBpsPercent(deal.platformFeeBps)})
            </p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
              {formatUsdc(deal.totalPlatform)}{" "}
              <span className="text-xs font-normal text-muted">USDC</span>
            </p>
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Racha y período en curso */}
          <section className="space-y-5 rounded-2xl border border-border-low bg-card p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-wide text-muted">
                Racha y períodos
              </h2>
              <span className="font-mono text-xs font-semibold">
                {projected.streak} / {deal.requiredStreak} cumplidos
              </span>
            </div>

            <div className="flex gap-2">
              {Array.from({ length: deal.requiredStreak }).map((_, idx) => {
                const filled = idx < projected.streak;
                return (
                  <div
                    key={idx}
                    className={`h-2.5 flex-1 rounded-full transition ${
                      filled ? "bg-emerald-500" : "bg-cream"
                    }`}
                  />
                );
              })}
            </div>

            {deal.status === "Active" ? (
              <div className="space-y-3 rounded-xl border border-border-low bg-cream/35 p-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">
                    Período en curso (#{projected.currentPeriodIndex + 1})
                  </span>
                  <span className="font-mono text-muted">
                    Cierra en {formatDuration(projected.secondsLeftInPeriod)}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-background">
                  <div
                    className="h-full bg-primary transition-all"
                    style={{ width: `${currentPeriodPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between font-mono">
                  <span>
                    Recaudado: {formatUsdc(projected.currentPeriodRevenue)} USDC
                  </span>
                  <span className="text-muted">
                    Meta: {formatUsdc(deal.threshold)} USDC
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted">
                {deal.status === "Open" &&
                  "Los períodos comienzan cuando un operador acepta el acuerdo."}
                {deal.status === "Bought" &&
                  "El acuerdo se cerró tras la compra del operador."}
                {deal.status === "Reverted" &&
                  "El acuerdo se cerró tras la reversión al dev."}
              </p>
            )}

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-border-low p-3">
                <p className="text-muted">Compra habilitada</p>
                <p className="mt-1 font-semibold">
                  {projected.buyoutUnlocked
                    ? "Sí (desbloqueada)"
                    : `No (faltan ${Math.max(0, deal.requiredStreak - projected.streak)} períodos)`}
                </p>
              </div>
              <div className="rounded-xl border border-border-low p-3">
                <p className="text-muted">Ingreso mensual (racha)</p>
                <p className="mt-1 font-mono font-semibold">
                  {projected.monthlyRevenue !== null
                    ? `${formatUsdc(projected.monthlyRevenue)} USDC`
                    : "Se fija al completar racha"}
                </p>
              </div>
            </div>
          </section>

          {/* Comprar y Revertir */}
          <section className="space-y-4">
            {/* Tarjeta de compra (Buyout) */}
            <div className="space-y-4 rounded-2xl border border-border-low bg-card p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold uppercase tracking-wide text-muted">
                  Opción de compra (Operador)
                </h2>
                {deal.status === "Bought" && (
                  <span className="text-xs font-semibold text-purple-600 dark:text-purple-300">
                    Comprado
                  </span>
                )}
              </div>

              <FormulaBreakdown formula={deal.priceFormula} />

              {deal.status === "Bought" && deal.boughtPrice !== null && (
                <div className="space-y-1 rounded-xl border border-purple-500/30 bg-purple-500/10 p-3 text-xs">
                  <p className="font-semibold text-purple-700 dark:text-purple-300">
                    Compra ejecutada por {formatUsdc(deal.boughtPrice)} USDC
                  </p>
                  <p className="text-muted">
                    El operador es dueño del producto y terminó la intervención
                    de Novate.
                  </p>
                </div>
              )}

              {deal.status === "Active" && (
                <>
                  {buyoutCalc.ok ? (
                    <div className="space-y-1.5 rounded-xl border border-border-low bg-cream/40 p-4 text-xs">
                      <div className="flex justify-between">
                        <span className="text-muted">Precio pactado</span>
                        <span className="font-mono text-sm tabular-nums">
                          {formatUsdc(buyoutCalc.breakdown.totalPrice)} USDC
                        </span>
                      </div>
                      {buyoutCalc.breakdown.paid > 0n && (
                        <div className="flex justify-between">
                          <span className="text-muted">
                            Ya pagado con la compra forzosa
                          </span>
                          <span className="font-mono text-sm tabular-nums">
                            {formatUsdc(buyoutCalc.breakdown.paid)} USDC
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span className="text-muted">Falta pagar</span>
                        <span className="font-mono text-sm font-bold tabular-nums">
                          {formatUsdc(buyoutCalc.breakdown.price)} USDC
                        </span>
                      </div>
                      {projected.buyoutUnlocked && (
                        <p className="pt-1 text-muted">
                          Compra habilitada: la parte del operador de cada cobro
                          va al dev hasta completar el precio, y el acuerdo ya no
                          se puede revertir.
                        </p>
                      )}
                      <div className="flex justify-between">
                        <span className="text-muted">
                          Comisión Novate ({formatBpsPercent(deal.platformFeeBps)})
                        </span>
                        <span className="font-mono tabular-nums">
                          {formatUsdc(buyoutCalc.breakdown.fee)} USDC
                        </span>
                      </div>
                      <div className="flex justify-between border-t border-border-low pt-1.5">
                        <span className="font-medium">Recibe el Dev</span>
                        <span className="font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                          {formatUsdc(buyoutCalc.breakdown.devReceives)} USDC
                        </span>
                      </div>
                    </div>
                  ) : (
                    <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-700 dark:text-amber-300">
                      {buyoutCalc.error}
                    </p>
                  )}

                  {!isOperator && deal.operator && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-low bg-cream/30 px-3.5 py-2 text-xs text-muted">
                      <span>
                        Solo el operador titular ({ellipsify(deal.operator, 4)})
                        puede comprar.
                      </span>
                      {identity.source === "demo" && (
                        <button
                          type="button"
                          onClick={() =>
                            identity.setDemoWalletId(DEMO_WALLETS[1].id)
                          }
                          className="cursor-pointer font-semibold text-foreground underline underline-offset-2"
                        >
                          Cambiar a rol Operador
                        </button>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={
                      !projected.buyoutUnlocked ||
                      !isOperator ||
                      !buyoutCalc.ok ||
                      busyAction !== null
                    }
                    onClick={handleBuyout}
                    className="w-full cursor-pointer rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:pointer-events-none disabled:opacity-45"
                  >
                    {busyAction === "buyout"
                      ? "Ejecutando compra..."
                      : buyoutCalc.ok
                        ? `Comprar producto por ${formatUsdc(buyoutCalc.breakdown.price)} USDC`
                        : "Compra no disponible"}
                  </button>
                </>
              )}
            </div>

            {/* Tarjeta de reversión */}
            <div className="space-y-3 rounded-2xl border border-border-low bg-card p-6">
              <h2 className="text-sm font-bold uppercase tracking-wide text-muted">
                Reversión por falta de ventas
              </h2>
              <p className="text-xs text-muted">
                Plazo máximo sin ventas:{" "}
                <span className="font-semibold text-foreground">
                  {formatDuration(deal.inactivitySecs)}
                </span>{" "}
                desde el último cobro (o desde la aceptación si nunca hubo
                cobros). Cualquier wallet puede ejecutarla si vence.
              </p>

              {deal.status === "Active" && (
                <>
                  <div className="rounded-xl border border-border-low bg-cream/35 px-3.5 py-2.5 text-xs">
                    {projected.canRevert ? (
                      <span className="font-semibold text-rose-600 dark:text-rose-400">
                        Plazo vencido: el acuerdo ya puede revertirse al dev.
                      </span>
                    ) : (
                      <span>
                        Tiempo restante antes de poder revertir:{" "}
                        <strong className="font-mono">
                          {formatDuration(projected.secondsUntilRevert)}
                        </strong>
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={
                      !projected.canRevert ||
                      !identity.address ||
                      busyAction !== null
                    }
                    onClick={handleRevert}
                    className="w-full cursor-pointer rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-xs font-semibold text-destructive transition hover:bg-destructive/20 disabled:pointer-events-none disabled:opacity-45"
                  >
                    {busyAction === "revert"
                      ? "Revirtiendo..."
                      : !identity.address && projected.canRevert
                        ? "Conectá wallet para revertir"
                        : "Revertir acuerdo al dev"}
                  </button>
                </>
              )}

              {deal.status === "Reverted" && (
                <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs font-semibold text-rose-700 dark:text-rose-300">
                  El acuerdo fue revertido: el operador perdió la licencia y el
                  producto volvió al dev.
                </p>
              )}
            </div>
          </section>
        </div>

        {/* Reglas y cuentas + historial */}
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="space-y-3 rounded-2xl border border-border-low bg-card p-6 text-xs">
            <h2 className="text-sm font-bold uppercase tracking-wide text-muted">
              Partes y reglas inmutables
            </h2>
            <div className="space-y-2">
              <div className="flex justify-between gap-2">
                <span className="text-muted">Dev</span>
                <span className="font-mono">{ellipsify(deal.dev, 8)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted">Operador titular</span>
                <span className="font-mono">
                  {deal.operator ? ellipsify(deal.operator, 8) : "Sin asignar"}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted">Plataforma (Treasury)</span>
                <span className="font-mono">{ellipsify(deal.treasury, 8)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted">Mint USDC</span>
                <span className="font-mono">{ellipsify(deal.mint, 8)}</span>
              </div>
              <div className="flex justify-between gap-2 border-t border-border-low pt-2">
                <span className="text-muted">Reparto del neto</span>
                <span className="font-semibold">
                  {formatBpsPercent(deal.splitDevBps)} dev /{" "}
                  {formatBpsPercent(splitOpBps)} operador
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted">Meta por período</span>
                <span className="font-mono font-semibold">
                  {formatUsdc(deal.threshold)} USDC /{" "}
                  {formatDuration(deal.periodSecs)}
                </span>
              </div>
            </div>
          </section>

          <section className="space-y-3 rounded-2xl border border-border-low bg-card p-6">
            <h2 className="text-sm font-bold uppercase tracking-wide text-muted">
              {IS_MOCK_MODE ? "Historial de eventos" : "Actividad on-chain"}
            </h2>
            {IS_MOCK_MODE ? (
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {[...deal.events].reverse().map((ev) => (
                  <div
                    key={ev.id}
                    className="space-y-1 rounded-xl border border-border-low bg-cream/30 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold uppercase">
                        {ev.type === "created" && "Creado"}
                        {ev.type === "accepted" && "Aceptado"}
                        {ev.type === "paid" && "Cobro USDC"}
                        {ev.type === "bought" && "Comprado"}
                        {ev.type === "reverted" && "Revertido"}
                      </span>
                      <span className="font-mono text-[11px] text-muted">
                        {ellipsify(ev.actor, 4)}
                      </span>
                    </div>
                    {ev.amount !== undefined && (
                      <p className="font-mono">
                        Monto: {formatUsdc(ev.amount)} USDC
                        {ev.fee !== undefined &&
                          ` · Plat.: ${formatUsdc(ev.fee)}`}
                        {ev.devShare !== undefined &&
                          ` · Dev: ${formatUsdc(ev.devShare)}`}
                        {ev.operatorShare !== undefined &&
                          ` · Op.: ${formatUsdc(ev.operatorShare)}`}
                      </p>
                    )}
                    {ev.note && <p className="text-muted">{ev.note}</p>}
                    <p className="font-mono text-[10px] text-muted">
                      tx: {ev.signature}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-3 text-xs text-muted">
                <p>
                  Los totales y la racha se leen directamente de la cuenta PDA
                  del acuerdo en Solana. Podés revisar todas las transacciones
                  en el explorador.
                </p>
                <a
                  href={getExplorerUrl(`/address/${deal.id}`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border-low bg-cream/60 px-3.5 py-2 font-semibold text-foreground transition hover:bg-cream"
                >
                  Abrir cuenta del acuerdo en Solana Explorer ↗
                </a>
              </div>
            )}
          </section>
        </div>
      </div>
    </NovateShell>
  );
}
