"use client";

import { ArrowLeft, ArrowRight, BadgeCheck, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useCluster } from "../components/cluster-context";
import {
  SplitBreakdownCard,
  StatusBadge,
  useSigningPhase,
} from "../components/deal-ui";
import { NovateShell } from "../components/novate-shell";
import {
  Button,
  Card,
  CardContent,
  Chip,
  Field,
  FilterChip,
  Input,
  InsetSurface,
  SigningStatusBanner,
  Skeleton,
  buttonVariants,
  signingPhaseLabel,
} from "../components/ui";
import {
  buildReturnUrlWithTx,
  parseCheckoutAmount,
  parseCheckoutReturnUrl,
} from "../lib/checkout-params";
import { parseTransactionError } from "../lib/errors";
import { ellipsify } from "../lib/explorer";
import { t, useLanguage } from "../lib/i18n";
import { safeExternalUrl } from "../lib/safe-url";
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
    <Suspense fallback={<CheckoutSkeleton />}>
      <CheckoutPageContent />
    </Suspense>
  );
}

function CheckoutSkeleton() {
  return (
    <NovateShell>
      <div className="mx-auto max-w-xl space-y-6">
        <Skeleton className="h-14 w-64" />
        <Skeleton className="h-[460px] w-full rounded-2xl" />
      </div>
    </NovateShell>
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
  const signing = useSigningPhase();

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

  const effectiveAmountInput = fixedAmount
    ? fixedAmount.formatted
    : amountInput;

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
        <div className="mx-auto max-w-xl space-y-5">
          <Skeleton className="h-14 w-64" />
          <Skeleton className="h-[460px] w-full rounded-2xl" />
        </div>
      </NovateShell>
    );
  }

  if (!deal) {
    return (
      <NovateShell>
        <Card className="mx-auto max-w-lg p-8 text-center">
          <div className="space-y-4">
            <h1 className="font-display text-xl font-bold text-foreground">
              {t(lang, "Deal not found", "Acuerdo no encontrado")}
            </h1>
            {error != null && (
              <p
                role="alert"
                className="text-sm font-medium text-status-danger-fg"
              >
                {parseTransactionError(error, lang)}
              </p>
            )}
            <div>
              <Link
                href="/explorar"
                className={buttonVariants({ variant: "primary", size: "md" })}
              >
                {t(lang, "Back to Explore", "Volver a Explorar")}
              </Link>
            </div>
          </div>
        </Card>
      </NovateShell>
    );
  }

  const amountError =
    fixedAmount === null &&
    amountInput.trim().length > 0 &&
    (parsedAmount === null || parsedAmount <= 0n)
      ? t(
          lang,
          "Enter a valid amount greater than 0 USDC.",
          "Ingresá un monto válido mayor a 0 USDC."
        )
      : undefined;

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
      const res = await signing.run(() =>
        client.payDeal(deal.id, identity.address!, parsedAmount)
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
      <div className="mx-auto max-w-xl space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <h1 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {deal.productName}
            </h1>
            <a
              href={safeExternalUrl(deal.productUrl) ?? undefined}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 break-all text-sm text-muted-foreground underline hover:text-foreground"
            >
              <span>{deal.productUrl}</span>
              <ExternalLink size={12} strokeWidth={2} aria-hidden="true" />
            </a>
          </div>
          <StatusBadge status={deal.status} lang={lang} />
        </div>

        {deal.status !== "Active" && (
          <InsetSurface
            role="status"
            className="border-status-danger-border bg-status-danger-bg text-sm font-medium text-status-danger-fg"
          >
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
          </InsetSurface>
        )}

        <Card>
          <CardContent className="p-5 sm:p-6">
            <form onSubmit={handlePay} className="space-y-5">
              <div className="space-y-2.5">
                <Field
                  id="payAmount"
                  label={t(
                    lang,
                    "Amount to pay (USDC)",
                    "Monto a pagar (USDC)"
                  )}
                  labelAside={
                    <span className="inline-flex items-center gap-2">
                      {fixedAmount !== null && (
                        <Chip size="sm">
                          {t(lang, "Fixed amount", "Monto fijo")}
                        </Chip>
                      )}
                      <span>
                        {t(lang, "Customer:", "Cliente:")}{" "}
                        <span
                          className={
                            identity.address
                              ? "font-mono tabular-nums text-foreground"
                              : "text-muted-foreground"
                          }
                        >
                          {identity.address
                            ? ellipsify(identity.address, 4)
                            : t(lang, "Disconnected", "Sin conectar")}
                        </span>
                      </span>
                    </span>
                  }
                  error={amountError}
                >
                  {({ id: fieldId, describedBy, invalid }) => (
                    <Input
                      id={fieldId}
                      type="text"
                      inputMode="decimal"
                      invalid={invalid}
                      aria-describedby={describedBy}
                      value={effectiveAmountInput}
                      onChange={(e) => {
                        if (fixedAmount === null) {
                          setAmountInput(e.target.value);
                        }
                      }}
                      readOnly={fixedAmount !== null}
                      disabled={
                        deal.status !== "Active" || fixedAmount !== null
                      }
                      className="min-h-14 px-4 py-3 font-display text-3xl font-bold tabular-nums"
                    />
                  )}
                </Field>

                {fixedAmount === null && (
                  <div className="flex flex-wrap gap-2">
                    {QUICK_AMOUNTS.map((preset) => (
                      <FilterChip
                        key={preset}
                        active={amountInput.trim() === preset}
                        disabled={deal.status !== "Active"}
                        onClick={() => setAmountInput(preset)}
                      >
                        <span className="tabular-nums">{preset} USDC</span>
                      </FilterChip>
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
                <InsetSurface className="text-sm text-muted-foreground">
                  {t(
                    lang,
                    "Enter a valid amount > 0 to preview the exact split.",
                    "Ingresá un monto válido mayor a 0 para ver cómo se divide tu pago."
                  )}
                </InsetSurface>
              )}

              <InsetSurface className="space-y-1.5 text-xs text-muted-foreground">
                <p className="font-semibold text-foreground">
                  {t(
                    lang,
                    "Destination accounts verified against the deal (ATAs):",
                    "Cuentas de destino verificadas contra el acuerdo (ATAs):"
                  )}
                </p>
                <div className="grid gap-1 sm:grid-cols-2">
                  <p>
                    {t(lang, "Platform:", "Plataforma:")}{" "}
                    <span className="font-mono tabular-nums text-foreground">
                      {ellipsify(deal.treasury, 6)}
                    </span>
                  </p>
                  <p>
                    Dev:{" "}
                    <span className="font-mono tabular-nums text-foreground">
                      {ellipsify(deal.dev, 6)}
                    </span>
                  </p>
                  <p>
                    {t(lang, "Operator:", "Operador:")}{" "}
                    <span
                      className={
                        deal.operator
                          ? "font-mono tabular-nums text-foreground"
                          : "text-muted-foreground"
                      }
                    >
                      {deal.operator
                        ? ellipsify(deal.operator, 6)
                        : t(lang, "Unassigned", "Sin asignar")}
                    </span>
                  </p>
                  <p>
                    {t(lang, "USDC Mint:", "Token USDC:")}{" "}
                    <span className="font-mono tabular-nums text-foreground">
                      {ellipsify(deal.mint, 6)}
                    </span>
                  </p>
                </div>
              </InsetSurface>

              {!identity.address && deal.status === "Active" && (
                <InsetSurface className="border-status-waiting-border bg-status-waiting-bg text-xs font-medium text-status-waiting-fg">
                  {t(
                    lang,
                    "Connect your wallet top-right to pay in USDC.",
                    "Conectá tu wallet arriba a la derecha para pagar en USDC."
                  )}
                </InsetSurface>
              )}

              <SigningStatusBanner phase={signing.phase} lang={lang} />

              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={isPaying}
                loadingText={
                  signingPhaseLabel(signing.phase, lang) ||
                  t(lang, "Processing payment…", "Procesando cobro…")
                }
                disabled={!canPay || isPaying}
                className="w-full"
              >
                {!identity.address
                  ? t(
                      lang,
                      "Connect wallet to pay",
                      "Conectá wallet para pagar"
                    )
                  : split
                    ? `${t(lang, "Pay", "Pagar")} ${formatUsdc(split.gross, { lang })} USDC`
                    : t(lang, "Pay in USDC", "Pagar en USDC")}
              </Button>

              {lastSignature && (
                <InsetSurface
                  role="status"
                  className="space-y-3 border-status-active-border bg-status-active-bg p-4"
                >
                  <div className="flex items-center gap-2 font-semibold text-status-active-fg">
                    <BadgeCheck size={18} strokeWidth={2} aria-hidden="true" />
                    <span className="text-sm">
                      {t(
                        lang,
                        "Payment recorded successfully",
                        "Cobro registrado correctamente"
                      )}
                    </span>
                  </div>

                  {IS_MOCK_MODE ? (
                    <p className="font-mono text-xs tabular-nums text-foreground">
                      {t(lang, "Signature (simulated):", "Firma (simulada):")}{" "}
                      {lastSignature}
                    </p>
                  ) : (
                    <p className="text-xs">
                      <a
                        href={getExplorerUrl(`/tx/${lastSignature}`)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-medium text-status-active-fg underline"
                      >
                        <span>
                          {t(lang, "Verify on Solana", "Verificar en Solana")}
                        </span>
                        <span className="font-mono tabular-nums">
                          ({ellipsify(lastSignature, 6)})
                        </span>
                        <ExternalLink
                          size={12}
                          strokeWidth={2}
                          aria-hidden="true"
                        />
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
                        className={buttonVariants({
                          variant: "secondary",
                          size: "sm",
                        })}
                      >
                        <span>
                          {t(
                            lang,
                            `Back to ${returnTarget.domain}`,
                            `Volver a ${returnTarget.domain}`
                          )}
                        </span>
                        <ArrowRight
                          size={14}
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                      </a>
                    )}
                    <Link
                      href={`/acuerdo?id=${deal.id}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-status-active-fg underline"
                    >
                      <span>
                        {t(
                          lang,
                          "View impact in deal dashboard",
                          "Ver impacto en el panel del acuerdo"
                        )}
                      </span>
                      <ArrowRight
                        size={13}
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    </Link>
                  </div>
                </InsetSurface>
              )}
            </form>
          </CardContent>
        </Card>

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
          <Link
            href={`/acuerdo?id=${deal.id}`}
            className="inline-flex items-center gap-1.5 font-semibold text-foreground underline hover:text-accent-ink"
          >
            <ArrowLeft size={13} strokeWidth={2} aria-hidden="true" />
            <span>
              {t(lang, "Back to deal dashboard", "Volver al panel del acuerdo")}
            </span>
          </Link>
          {footerSampleSplit && (
            <span className="tabular-nums">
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
