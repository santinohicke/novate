"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useCluster } from "../components/cluster-context";
import { SplitBreakdownCard, StatusBadge } from "../components/deal-ui";
import { NovateShell } from "../components/novate-shell";
import { parseTransactionError } from "../lib/errors";
import { ellipsify } from "../lib/explorer";
import { t, useLanguage } from "../lib/i18n";
import {
  buildReturnUrlWithTx,
  parseCheckoutAmount,
  parseCheckoutReturnUrl,
} from "../lib/checkout-params";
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
  const searchParams = useSearchParams();
  const id = searchParams.get("id") ?? "";
  const amountParam = searchParams.get("amount");
  const returnParam = searchParams.get("return");
  const { deal, isLoading, error } = useNovateDealState(id);
  const identity = useActiveIdentity();
  const client = useNovateClient();
  const { getExplorerUrl } = useCluster();
  const { lang } = useLanguage();

  const [amountInput, setAmountInput] = useState("100");
  const [isPaying, setIsPaying] = useState(false);
  const [lastSignature, setLastSignature] = useState<string | null>(null);

  const fixedAmount = useMemo(
    () => parseCheckoutAmount(amountParam),
    [amountParam]
  );
  const returnTarget = useMemo(
    () => parseCheckoutReturnUrl(returnParam),
    [returnParam]
  );

  const effectiveAmountInput = fixedAmount ? fixedAmount.formatted : amountInput;

  const parsedAmount = useMemo(
    () => (fixedAmount ? fixedAmount.units : parseUsdcToUnits(amountInput)),
    [fixedAmount, amountInput]
  );

  const split = useMemo(() => {
    if (!deal || parsedAmount === null || parsedAmount <= 0n) return null;
    return calculatePaymentSplit(
      parsedAmount,
      deal.platformFeeBps,
      deal.splitDevBps
    );
  }, [deal, parsedAmount]);

  const footerSampleSplit = useMemo(() => {
    if (!deal) return null;
    return calculatePaymentSplit(
      100n * USDC_UNIT,
      deal.platformFeeBps,
      deal.splitDevBps
    );
  }, [deal]);

  if (isLoading && !deal) {
    return (
      <NovateShell>
        <div className="rounded-2xl border border-border-low bg-card p-8 text-center text-sm text-muted">
          {t(lang, "Loading checkout...", "Cargando checkout del acuerdo...")}
        </div>
      </NovateShell>
    );
  }

  if (!deal) {
    return (
      <NovateShell>
        <div className="space-y-3 rounded-2xl border border-border-low bg-card p-8 text-center">
          <h1 className="text-lg font-bold">
            {t(lang, "Deal not found", "Acuerdo no encontrado")}
          </h1>
          {error != null && (
            <p className="text-xs text-destructive">
              {parseTransactionError(error, lang)}
            </p>
          )}
          <Link
            href="/explorar"
            className="inline-block rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
          >
            {t(lang, "Back to Explore", "Volver a Explorar")}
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
      toast.error(
        t(
          lang,
          "Connect your wallet to pay in USDC.",
          "Conectá tu wallet para pagar en USDC."
        )
      );
      return;
    }
    if (parsedAmount === null || parsedAmount <= 0n) {
      toast.error(
        t(
          lang,
          "Enter a valid amount greater than 0 USDC.",
          "Ingresá un monto válido mayor a 0 USDC."
        )
      );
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
        t(
          lang,
          `Payment of ${formatUsdc(res.split.gross, { lang })} USDC executed and split.`,
          `Pago de ${formatUsdc(res.split.gross, { lang })} USDC ejecutado y dividido.`
        )
      );
    } catch (err) {
      toast.error(parseTransactionError(err, lang));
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
              {t(lang, "Customer Checkout (USDC)", "Checkout del Cliente (USDC)")}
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
          <StatusBadge status={deal.status} lang={lang} />
        </div>

        {deal.status !== "Active" && (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-300">
            {deal.status === "Open" &&
              t(
                lang,
                "This deal is still Open (no operator yet). Payments require an Active deal.",
                "Este acuerdo todavía está Abierto (sin operador). No admite cobros hasta que un operador lo acepte."
              )}
            {deal.status === "Bought" &&
              t(
                lang,
                "This deal was Bought by the operator. No further Novate payments are accepted.",
                "Este acuerdo ya fue Comprado por el operador. Terminó la intervención de Novate y no admite más cobros."
              )}
            {deal.status === "Reverted" &&
              t(
                lang,
                "This deal was Reverted due to inactivity.",
                "Este acuerdo fue Revertido por falta de ventas. No admite más cobros."
              )}
          </div>
        )}

        <form
          onSubmit={handlePay}
          className="space-y-5 rounded-2xl border border-border-low bg-card p-6"
        >
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <label htmlFor="payAmount" className="font-semibold">
                  {t(lang, "Amount to pay in USDC", "Monto a pagar en USDC")}
                </label>
                {fixedAmount !== null && (
                  <span className="rounded-md border border-border-low bg-cream/70 px-2 py-0.5 text-[11px] font-semibold text-foreground">
                    {t(lang, "Fixed amount", "Monto fijo")}
                  </span>
                )}
              </div>
              <span className="font-mono text-muted">
                {t(lang, "Customer:", "Cliente:")}{" "}
                {identity.address
                  ? ellipsify(identity.address, 4)
                  : t(lang, "Disconnected", "Sin conectar")}
              </span>
            </div>
            <input
              id="payAmount"
              type="text"
              inputMode="decimal"
              value={effectiveAmountInput}
              onChange={(e) => {
                if (fixedAmount === null) {
                  setAmountInput(e.target.value);
                }
              }}
              readOnly={fixedAmount !== null}
              disabled={deal.status !== "Active" || fixedAmount !== null}
              className="w-full rounded-xl border border-border bg-background px-4 py-3 font-mono text-2xl font-bold tabular-nums outline-none transition focus:border-foreground disabled:cursor-not-allowed disabled:bg-cream/40 disabled:text-foreground/85"
            />
            {fixedAmount === null && (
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
            )}
          </div>

          {split ? (
            <SplitBreakdownCard
              split={split}
              platformFeeBps={deal.platformFeeBps}
              splitDevBps={deal.splitDevBps}
              title={t(
                lang,
                "Split preview before confirming",
                "Vista previa del reparto antes de confirmar"
              )}
              lang={lang}
            />
          ) : (
            <div className="rounded-xl border border-border-low bg-cream/30 p-4 text-xs text-muted">
              {t(
                lang,
                "Enter a valid amount > 0 to preview the exact split.",
                "Ingresá un monto válido mayor a 0 para ver cómo se divide tu pago."
              )}
            </div>
          )}

          <div className="space-y-1 rounded-xl border border-border-low bg-cream/25 p-3 text-xs text-muted">
            <p className="font-semibold text-foreground">
              {t(
                lang,
                "Destination accounts verified against the deal (ATAs):",
                "Cuentas de destino verificadas contra el acuerdo (ATAs):"
              )}
            </p>
            <p className="font-mono">
              {t(lang, "Platform:", "Plataforma:")} {ellipsify(deal.treasury, 6)}
            </p>
            <p className="font-mono">Dev: {ellipsify(deal.dev, 6)}</p>
            <p className="font-mono">
              {t(lang, "Operator:", "Operador:")}{" "}
              {deal.operator
                ? ellipsify(deal.operator, 6)
                : t(lang, "Unassigned", "Sin asignar")}
            </p>
            <p className="font-mono">
              {t(lang, "USDC Mint:", "Token USDC:")} {ellipsify(deal.mint, 6)}
            </p>
          </div>

          {!identity.address && deal.status === "Active" && (
            <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
              {t(
                lang,
                "Connect your wallet top-right to pay in USDC.",
                "Conectá tu wallet arriba a la derecha para pagar en USDC."
              )}
            </p>
          )}

          <button
            type="submit"
            disabled={!canPay || isPaying}
            className="w-full cursor-pointer rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground shadow-xs transition hover:bg-primary/90 disabled:pointer-events-none disabled:opacity-50"
          >
            {isPaying
              ? t(lang, "Processing payment...", "Procesando cobro...")
              : !identity.address
                ? t(lang, "Connect wallet to pay", "Conectá wallet para pagar")
                : split
                  ? `${t(lang, "Pay", "Pagar")} ${formatUsdc(split.gross, { lang })} USDC`
                  : t(lang, "Pay in USDC", "Pagar en USDC")}
          </button>

          {lastSignature && (
            <div className="space-y-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs">
              <p className="font-bold text-emerald-700 dark:text-emerald-300">
                {t(
                  lang,
                  "Payment recorded successfully",
                  "Cobro registrado correctamente"
                )}
              </p>
              {IS_MOCK_MODE ? (
                <p className="font-mono text-muted">
                  {t(lang, "Signature (simulated):", "Firma (simulada):")} {lastSignature}
                </p>
              ) : (
                <p>
                  <a
                    href={getExplorerUrl(`/tx/${lastSignature}`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono underline underline-offset-2"
                  >
                    {t(lang, "Verify on Solana", "Verificar en Solana")} (
                    {ellipsify(lastSignature, 6)})
                  </a>
                </p>
              )}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                {returnTarget && (
                  <a
                    href={buildReturnUrlWithTx(
                      returnTarget.url,
                      lastSignature
                    )}
                    className="inline-flex items-center gap-1 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition hover:bg-primary/90"
                  >
                    {t(
                      lang,
                      `Back to ${returnTarget.domain}`,
                      `Volver a ${returnTarget.domain}`
                    )}{" "}
                    →
                  </a>
                )}
                <Link
                  href={`/acuerdo?id=${deal.id}`}
                  className="inline-block font-semibold underline underline-offset-2"
                >
                  {t(
                    lang,
                    "View impact in deal dashboard →",
                    "Ver impacto en el panel del acuerdo →"
                  )}
                </Link>
              </div>
            </div>
          )}
        </form>

        <div className="flex items-center justify-between text-xs">
          <Link
            href={`/acuerdo?id=${deal.id}`}
            className="font-semibold text-muted underline underline-offset-2 hover:text-foreground"
          >
            ← {t(lang, "Back to deal dashboard", "Volver al panel del acuerdo")}
          </Link>
          {footerSampleSplit && (
            <span className="text-muted">
              100 USDC = {formatUsdc(footerSampleSplit.fee, { lang })}{" "}
              {t(lang, "platform", "plataforma")} /{" "}
              {formatUsdc(footerSampleSplit.dev, { lang })} dev /{" "}
              {formatUsdc(footerSampleSplit.operator, { lang })} op.
            </span>
          )}
        </div>
      </div>
    </NovateShell>
  );
}
