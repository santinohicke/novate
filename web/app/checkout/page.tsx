"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useCluster } from "../components/cluster-context";
import { SplitBreakdownCard, StatusBadge } from "../components/deal-ui";
import { NovateShell } from "../components/novate-shell";
import { parseTransactionError } from "../lib/errors";
import { ellipsify } from "../lib/explorer";
import {
  IS_MOCK_MODE,
  USDC_UNIT,
  calculatePaymentSplit,
  formatUsdc,
  parseUsdcToUnits,
  useActiveIdentity,
  useNovateClient,
  useNovateDealState,
} from "../lib/novate";

const QUICK_AMOUNTS = ["10", "50", "100", "250"];

export default function CheckoutPage() {
  return (
    <Suspense fallback={null}>
      <CheckoutPageContent />
    </Suspense>
  );
}

function CheckoutPageContent() {
  const id = useSearchParams().get("id") ?? "";
  const { deal, isLoading, error } = useNovateDealState(id);
  const identity = useActiveIdentity();
  const client = useNovateClient();
  const { getExplorerUrl } = useCluster();

  const [amountInput, setAmountInput] = useState("100");
  const [isPaying, setIsPaying] = useState(false);
  const [lastSignature, setLastSignature] = useState<string | null>(null);

  const parsedAmount = useMemo(
    () => parseUsdcToUnits(amountInput),
    [amountInput]
  );

  const split = useMemo(() => {
    if (!deal || parsedAmount === null || parsedAmount <= 0n) return null;
    return calculatePaymentSplit(
      parsedAmount,
      deal.platformFeeBps,
      deal.splitDevBps
    );
  }, [deal, parsedAmount]);

  if (isLoading && !deal) {
    return (
      <NovateShell>
        <div className="rounded-2xl border border-border-low bg-card p-8 text-center text-sm text-muted">
          Cargando checkout del acuerdo...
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

  const canPay =
    deal.status === "Active" &&
    parsedAmount !== null &&
    parsedAmount > 0n &&
    Boolean(identity.address);

  const handlePay = async (e: FormEvent) => {
    e.preventDefault();
    if (!identity.address) {
      toast.error("Conectá tu wallet para pagar en USDC.");
      return;
    }
    if (parsedAmount === null || parsedAmount <= 0n) {
      toast.error("Ingresá un monto válido mayor a 0 USDC.");
      return;
    }

    setIsPaying(true);
    try {
      const res = await client.payDeal(
        deal.id,
        identity.address,
        parsedAmount
      );
      setLastSignature(res.signature);
      toast.success(
        `Pago de ${formatUsdc(res.split.gross)} USDC ejecutado y dividido.`
      );
    } catch (err) {
      toast.error(parseTransactionError(err));
    } finally {
      setIsPaying(false);
    }
  };

  return (
    <NovateShell>
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              Checkout del Cliente (USDC)
            </p>
            <h1 className="mt-1 text-2xl font-black tracking-tight">
              {deal.productName}
            </h1>
            <a
              href={deal.productUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-muted underline underline-offset-2 hover:text-foreground"
            >
              {deal.productUrl}
            </a>
          </div>
          <StatusBadge status={deal.status} />
        </div>

        {deal.status !== "Active" && (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-300">
            {deal.status === "Open" &&
              "Este acuerdo todavía está Abierto (sin operador). No admite cobros hasta que un operador lo acepte."}
            {deal.status === "Bought" &&
              "Este acuerdo ya fue Comprado por el operador. Terminó la intervención de Novate y no admite más cobros."}
            {deal.status === "Reverted" &&
              "Este acuerdo fue Revertido por falta de ventas. No admite más cobros."}
          </div>
        )}

        <form
          onSubmit={handlePay}
          className="space-y-5 rounded-2xl border border-border-low bg-card p-6"
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="payAmount" className="font-semibold">
                Monto a pagar en USDC
              </label>
              <span className="font-mono text-muted">
                Cliente:{" "}
                {identity.address
                  ? ellipsify(identity.address, 4)
                  : "Sin conectar"}
              </span>
            </div>
            <input
              id="payAmount"
              type="text"
              inputMode="decimal"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              disabled={deal.status !== "Active"}
              className="w-full rounded-xl border border-border bg-background px-4 py-3 font-mono text-2xl font-bold tabular-nums outline-none transition focus:border-foreground disabled:opacity-50"
            />
            <div className="flex flex-wrap gap-2">
              {QUICK_AMOUNTS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={deal.status !== "Active"}
                  onClick={() => setAmountInput(preset)}
                  className="cursor-pointer rounded-lg border border-border-low bg-cream/60 px-3 py-1 text-xs font-semibold transition hover:bg-cream disabled:opacity-40"
                >
                  {preset} USDC
                </button>
              ))}
            </div>
          </div>

          {split ? (
            <SplitBreakdownCard
              split={split}
              platformFeeBps={deal.platformFeeBps}
              splitDevBps={deal.splitDevBps}
              title="Vista previa del reparto antes de confirmar"
            />
          ) : (
            <div className="rounded-xl border border-border-low bg-cream/30 p-4 text-xs text-muted">
              Ingresá un monto válido mayor a 0 para ver cómo se divide tu pago
              entre la plataforma, el dev y el operador.
            </div>
          )}

          <div className="space-y-1 rounded-xl border border-border-low bg-cream/25 p-3 text-xs text-muted">
            <p className="font-semibold text-foreground">
              Cuentas de destino verificadas contra el acuerdo (ATAs):
            </p>
            <p className="font-mono">Plataforma: {ellipsify(deal.treasury, 6)}</p>
            <p className="font-mono">Dev: {ellipsify(deal.dev, 6)}</p>
            <p className="font-mono">
              Operador:{" "}
              {deal.operator ? ellipsify(deal.operator, 6) : "Sin asignar"}
            </p>
            <p className="font-mono">Token USDC: {ellipsify(deal.mint, 6)}</p>
          </div>

          {!identity.address && deal.status === "Active" && (
            <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
              Conectá tu wallet arriba a la derecha para pagar en USDC.
            </p>
          )}

          <button
            type="submit"
            disabled={!canPay || isPaying}
            className="w-full cursor-pointer rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground shadow-xs transition hover:bg-primary/90 disabled:pointer-events-none disabled:opacity-50"
          >
            {isPaying
              ? "Procesando cobro..."
              : !identity.address
                ? "Conectá wallet para pagar"
                : split
                  ? `Pagar ${formatUsdc(split.gross)} USDC`
                  : "Pagar en USDC"}
          </button>

          {lastSignature && (
            <div className="space-y-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs">
              <p className="font-bold text-emerald-700 dark:text-emerald-300">
                Cobro registrado correctamente
              </p>
              {IS_MOCK_MODE ? (
                <p className="font-mono text-muted">
                  Firma (simulada): {lastSignature}
                </p>
              ) : (
                <p>
                  <a
                    href={getExplorerUrl(`/tx/${lastSignature}`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono underline underline-offset-2"
                  >
                    Ver transacción en Solana Explorer ({ellipsify(lastSignature, 6)})
                  </a>
                </p>
              )}
              <Link
                href={`/acuerdo?id=${deal.id}`}
                className="inline-block font-semibold underline underline-offset-2"
              >
                Ver impacto en el panel del acuerdo →
              </Link>
            </div>
          )}
        </form>

        <div className="flex items-center justify-between text-xs">
          <Link
            href={`/acuerdo?id=${deal.id}`}
            className="font-semibold text-muted underline underline-offset-2 hover:text-foreground"
          >
            ← Volver al panel del acuerdo
          </Link>
          <span className="text-muted">
            Ejemplo CA1: 100 USDC = {formatUsdc(3n * USDC_UNIT)} plataforma /{" "}
            {formatUsdc(48_500_000n)} dev / {formatUsdc(48_500_000n)} op.
          </span>
        </div>
      </div>
    </NovateShell>
  );
}
