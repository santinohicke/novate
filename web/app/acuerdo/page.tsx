"use client";

import {
  ArrowRight,
  BadgeCheck,
  Check,
  Copy,
  ExternalLink,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { toast } from "sonner";
import { useCluster } from "../components/cluster-context";
import {
  CategoryBadge,
  CoverImage,
  FormulaBreakdown,
  NegotiableTermsFormFields,
  StatusBadge,
  parseTermsFormState,
  termsFormFromNegotiableTerms,
  useSigningPhase,
  type TermsFormState,
} from "../components/deal-ui";
import { NovateShell } from "../components/novate-shell";
import {
  PaymentButtonPanel,
  nonActivePaymentButtonReason,
} from "../components/payment-button-builder";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Chip,
  InsetSurface,
  SigningStatusBanner,
  Skeleton,
  StatusChip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  buttonVariants,
  signingPhaseLabel,
} from "../components/ui";
import { parseTransactionError } from "../lib/errors";
import { ellipsify } from "../lib/explorer";
import { t, useLanguage } from "../lib/i18n";
import { safeExternalUrl } from "../lib/safe-url";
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
  useNovateNegotiationsState,
  useNowSeconds,
} from "../lib/novate";

export default function DealPanelPage() {
  return (
    <Suspense
      fallback={
        <NovateShell>
          <DealPanelSkeleton />
        </NovateShell>
      }
    >
      <DealPanelPageContent />
    </Suspense>
  );
}

function DealPanelSkeleton() {
  return (
    <div className="space-y-6">
      <Card className="overflow-hidden">
        <Skeleton className="aspect-video max-h-80 w-full rounded-none" />
        <div className="space-y-3 p-6">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-full max-w-xl" />
          <Skeleton className="h-4 w-48" />
        </div>
      </Card>
      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <Skeleton className="h-72 w-full rounded-2xl" />
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    </div>
  );
}

function DealPanelPageContent() {
  const id = useSearchParams().get("id") ?? "";
  const { deal, isLoading, error, refresh } = useNovateDealState(id);
  const { negotiations } = useNovateNegotiationsState();
  const nowSec = useNowSeconds();
  const identity = useActiveIdentity();
  const client = useNovateClient();
  const { getExplorerUrl } = useCluster();
  const { lang } = useLanguage();
  const signing = useSigningPhase();

  const [busyAction, setBusyAction] = useState<
    | "accept"
    | "buyout"
    | "revert"
    | "open_neg"
    | "accept_neg"
    | "counter_neg"
    | "close_neg"
    | null
  >(null);
  const [copiedCheckout, setCopiedCheckout] = useState(false);
  const [showPayButtonPanel, setShowPayButtonPanel] = useState(false);
  const [showNegForm, setShowNegForm] = useState(false);
  const [negFormState, setNegFormState] = useState<TermsFormState | null>(null);

  // Negociación privada del operador actual para este proyecto (solo visible a sus partes).
  const myOperatorNegotiation = useMemo(() => {
    if (!identity.address || !deal) return null;
    if (identity.address === deal.dev) return null;
    return (
      negotiations.find(
        (n) => n.dealId === deal.id && n.operator === identity.address
      ) ?? null
    );
  }, [negotiations, identity.address, deal]);

  const devIncomingCount = useMemo(() => {
    if (!identity.address || !deal || identity.address !== deal.dev) return 0;
    return negotiations.filter(
      (n) => n.dealId === deal.id && n.dev === identity.address
    ).length;
  }, [negotiations, identity.address, deal]);

  if (isLoading && !deal) {
    return (
      <NovateShell>
        <DealPanelSkeleton />
      </NovateShell>
    );
  }

  if (!deal) {
    return (
      <NovateShell>
        <Card className="mx-auto max-w-lg p-8 text-center">
          <div className="space-y-4">
            <h1 className="font-display text-xl font-bold text-foreground">
              {t(lang, "Project not found", "Proyecto no encontrado")}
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

  const projected = projectDealState(deal, nowSec);
  const buyoutCalc = calculateBuyout(deal, projected.monthlyRevenue);
  const splitOpBps = 10_000 - deal.splitDevBps;

  const isDev = identity.address != null && identity.address === deal.dev;
  const isOperator =
    identity.address != null &&
    deal.operator != null &&
    identity.address === deal.operator;
  const isBusy = busyAction !== null;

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
    toast.success(t(lang, "Checkout link copied", "Link de checkout copiado"));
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
        {t(lang, "Verify on Solana", "Verificar en Solana")}
      </a>
    ) : undefined;

  const handleAcceptPublished = async () => {
    if (!identity.address) {
      toast.error(
        t(
          lang,
          "Connect your wallet to sign these terms.",
          "Conectá tu wallet para firmar el acuerdo."
        )
      );
      return;
    }
    setBusyAction("accept");
    try {
      const res = await signing.run(() =>
        client.acceptDeal(deal.id, identity.address!, deal.termsVersion)
      );
      toast.success(
        t(
          lang,
          `Signed v${deal.termsVersion}! Deal is now Active.`,
          `Acuerdo aceptado (v${deal.termsVersion}). Licencia asignada.`
        ),
        {
          description: explorerDescription(res.signature),
        }
      );
    } catch (err) {
      toast.error(parseTransactionError(err, lang));
      void refresh();
    } finally {
      setBusyAction(null);
    }
  };

  const handleOpenNegotiation = async () => {
    if (!identity.address || !negFormState) return;
    const parsed = parseTermsFormState(negFormState, lang);
    if (!parsed.terms || parsed.error) {
      toast.error(
        parsed.error ?? t(lang, "Invalid terms.", "Condiciones inválidas.")
      );
      return;
    }
    setBusyAction("open_neg");
    try {
      const res = await signing.run(() =>
        client.openNegotiation(deal.id, parsed.terms!, identity.address!)
      );
      setShowNegForm(false);
      toast.success(
        t(
          lang,
          "Private negotiation opened. Waiting for dev response.",
          "Negociación privada abierta. Esperando respuesta del dev."
        ),
        { description: explorerDescription(res.signature) }
      );
    } catch (err) {
      toast.error(parseTransactionError(err, lang));
    } finally {
      setBusyAction(null);
    }
  };

  const handleAcceptNeg = async () => {
    if (!identity.address || !myOperatorNegotiation) return;
    setBusyAction("accept_neg");
    try {
      const res = await signing.run(() =>
        client.acceptNegotiation(myOperatorNegotiation.id, identity.address!)
      );
      toast.success(
        t(
          lang,
          "Negotiation accepted! Deal is now Active.",
          "¡Negociación aceptada! El acuerdo ya está Activo."
        ),
        { description: explorerDescription(res.signature) }
      );
    } catch (err) {
      toast.error(parseTransactionError(err, lang));
    } finally {
      setBusyAction(null);
    }
  };

  const handleCounterNeg = async () => {
    if (!identity.address || !myOperatorNegotiation || !negFormState) return;
    const parsed = parseTermsFormState(negFormState, lang);
    if (!parsed.terms || parsed.error) {
      toast.error(
        parsed.error ?? t(lang, "Invalid terms.", "Condiciones inválidas.")
      );
      return;
    }
    setBusyAction("counter_neg");
    try {
      const res = await signing.run(() =>
        client.counterOffer(
          myOperatorNegotiation.id,
          parsed.terms!,
          identity.address!
        )
      );
      setShowNegForm(false);
      toast.success(t(lang, "Counter-offer sent.", "Contraoferta enviada."), {
        description: explorerDescription(res.signature),
      });
    } catch (err) {
      toast.error(parseTransactionError(err, lang));
    } finally {
      setBusyAction(null);
    }
  };

  const handleCloseNeg = async () => {
    if (!identity.address || !myOperatorNegotiation) return;
    setBusyAction("close_neg");
    try {
      const res = await signing.run(() =>
        client.closeNegotiation(myOperatorNegotiation.id, identity.address!)
      );
      setShowNegForm(false);
      toast.success(t(lang, "Negotiation closed.", "Negociación cerrada."), {
        description: explorerDescription(res.signature),
      });
    } catch (err) {
      toast.error(parseTransactionError(err, lang));
    } finally {
      setBusyAction(null);
    }
  };

  const handleBuyout = async () => {
    if (!identity.address) {
      toast.error(
        t(
          lang,
          "Connect the licensed operator wallet.",
          "Conectá la wallet del operador titular."
        )
      );
      return;
    }
    setBusyAction("buyout");
    try {
      const res = await signing.run(() =>
        client.buyoutDeal(deal.id, identity.address!)
      );
      toast.success(
        t(
          lang,
          `Buyout completed for ${formatUsdc(res.buyout.price, { lang })} USDC.`,
          `Compra completada por ${formatUsdc(res.buyout.price, { lang })} USDC. Acuerdo cerrado.`
        ),
        {
          description: explorerDescription(res.signature),
        }
      );
    } catch (err) {
      toast.error(parseTransactionError(err, lang));
    } finally {
      setBusyAction(null);
    }
  };

  const handleRevert = async () => {
    if (!identity.address) {
      toast.error(
        t(
          lang,
          "Connect your wallet to revert.",
          "Conectá tu wallet para revertir el acuerdo."
        )
      );
      return;
    }
    setBusyAction("revert");
    try {
      const res = await signing.run(() =>
        client.revertDeal(deal.id, identity.address!)
      );
      toast.success(
        t(
          lang,
          "Deal reverted due to inactivity.",
          "Acuerdo revertido por falta de ventas."
        ),
        {
          description: explorerDescription(res.signature),
        }
      );
    } catch (err) {
      toast.error(parseTransactionError(err, lang));
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <NovateShell>
      <div className="space-y-6">
        {/* Portada grande y título */}
        <Card className="overflow-hidden">
          <CoverImage
            src={deal.imageUrl}
            alt={deal.productName}
            size="detail"
            seed={deal.id}
            category={deal.category}
            lang={lang}
          />

          <div className="flex flex-wrap items-start justify-between gap-4 p-5 sm:p-6">
            <div className="min-w-0 max-w-2xl space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                  {deal.productName}
                </h1>
                <StatusBadge status={deal.status} lang={lang} />
                <CategoryBadge category={deal.category} lang={lang} />
                <Chip size="sm" className="tabular-nums">
                  v{deal.termsVersion}
                </Chip>
                {projected.buyoutUnlocked && deal.status === "Active" && (
                  <Chip active size="sm">
                    <BadgeCheck size={13} strokeWidth={2} aria-hidden="true" />
                    <span>
                      {t(lang, "Buyout unlocked", "Compra habilitada")}
                    </span>
                  </Chip>
                )}
              </div>

              {deal.description && (
                <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                  {deal.description}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
                <a
                  href={safeExternalUrl(deal.productUrl) ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-w-0 items-center gap-1.5 break-all font-medium text-accent-ink underline hover:opacity-80"
                >
                  <span>{deal.productUrl}</span>
                  <ExternalLink
                    size={13}
                    strokeWidth={2}
                    aria-hidden="true"
                    className="shrink-0"
                  />
                </a>

                <span className="font-mono text-xs tabular-nums text-muted-foreground">
                  #{deal.dealId.toString()} · {ellipsify(deal.id, 8)}
                </span>

                {!IS_MOCK_MODE && (
                  <a
                    href={getExplorerUrl(`/address/${deal.id}`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground underline hover:text-foreground"
                  >
                    <span>
                      {t(lang, "Verify on Solana", "Verificar en Solana")}
                    </span>
                    <ExternalLink
                      size={12}
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  </a>
                )}
              </div>
            </div>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void refresh()}
            >
              <RefreshCw size={14} strokeWidth={2} aria-hidden="true" />
              <span>{t(lang, "Refresh", "Actualizar")}</span>
            </Button>
          </div>
        </Card>

        {/* Dos columnas: izquierda condiciones/estado, derecha panel fijo de acción según rol */}
        <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr] lg:items-start">
          {/* Columna izquierda: condiciones (tabla clara) y estado */}
          <div className="space-y-6">
            {deal.status !== "Open" && (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Card className="p-4">
                    <p className="text-xs text-muted-foreground">
                      {t(lang, "Total billed", "Total facturado")}
                    </p>
                    <p className="mt-1 font-display text-xl font-bold tabular-nums text-foreground">
                      {formatUsdc(deal.totalPaid, { lang })}{" "}
                      <span className="font-sans text-xs font-normal text-muted-foreground">
                        USDC
                      </span>
                    </p>
                  </Card>
                  <Card className="p-4">
                    <p className="text-xs text-muted-foreground">
                      {t(lang, "Dev received", "Dev cobrado")}
                    </p>
                    <p className="mt-1 font-display text-xl font-bold tabular-nums text-accent-ink">
                      {formatUsdc(deal.totalDev, { lang })}{" "}
                      <span className="font-sans text-xs font-normal text-muted-foreground">
                        USDC
                      </span>
                    </p>
                  </Card>
                  <Card className="p-4">
                    <p className="text-xs text-muted-foreground">
                      {t(lang, "Operator received", "Operador cobrado")}
                    </p>
                    <p className="mt-1 font-display text-xl font-bold tabular-nums text-foreground">
                      {formatUsdc(deal.totalOperator, { lang })}{" "}
                      <span className="font-sans text-xs font-normal text-muted-foreground">
                        USDC
                      </span>
                    </p>
                  </Card>
                  <Card className="p-4">
                    <p className="text-xs text-muted-foreground">
                      {t(lang, "Platform", "Plataforma")} (
                      {formatBpsPercent(deal.platformFeeBps, lang)})
                    </p>
                    <p className="mt-1 font-display text-xl font-bold tabular-nums text-foreground">
                      {formatUsdc(deal.totalPlatform, { lang })}{" "}
                      <span className="font-sans text-xs font-normal text-muted-foreground">
                        USDC
                      </span>
                    </p>
                  </Card>
                </div>

                {/* Racha y período en curso */}
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between gap-3">
                    <CardTitle>
                      {t(lang, "Streak & periods", "Racha y períodos")}
                    </CardTitle>
                    <span className="text-sm font-semibold tabular-nums text-foreground">
                      {projected.streak} / {deal.requiredStreak}{" "}
                      {t(lang, "completed", "cumplidos")}
                    </span>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div
                      className="flex gap-2"
                      role="img"
                      aria-label={t(
                        lang,
                        `${projected.streak} of ${deal.requiredStreak} periods completed`,
                        `${projected.streak} de ${deal.requiredStreak} períodos cumplidos`
                      )}
                    >
                      {Array.from({ length: deal.requiredStreak }).map(
                        (_, idx) => {
                          const filled = idx < projected.streak;
                          return (
                            <div
                              key={idx}
                              className={`h-2.5 flex-1 rounded-full ${
                                filled
                                  ? "bg-accent-ink"
                                  : "border border-border bg-surface"
                              }`}
                            />
                          );
                        }
                      )}
                    </div>

                    {deal.status === "Active" ? (
                      <InsetSurface className="space-y-2.5">
                        <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                          <span className="font-semibold text-foreground">
                            {t(lang, "Current period", "Período en curso")} (#
                            {projected.currentPeriodIndex + 1})
                          </span>
                          <span className="tabular-nums text-muted-foreground">
                            {t(lang, "Closes in", "Cierra en")}{" "}
                            {formatDuration(
                              projected.secondsLeftInPeriod,
                              lang
                            )}
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-card">
                          <div
                            className="h-full bg-accent-ink transition-[width] duration-200 motion-reduce:transition-none"
                            style={{ width: `${currentPeriodPct}%` }}
                          />
                        </div>
                        <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs tabular-nums">
                          <span className="font-medium text-foreground">
                            {t(lang, "Collected:", "Recaudado:")}{" "}
                            {formatUsdc(projected.currentPeriodRevenue, {
                              lang,
                            })}{" "}
                            USDC
                          </span>
                          <span className="text-muted-foreground">
                            {t(lang, "Goal:", "Meta:")}{" "}
                            {formatUsdc(deal.threshold, { lang })} USDC
                          </span>
                        </div>
                      </InsetSurface>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        {deal.status === "Bought" &&
                          t(
                            lang,
                            "Deal closed after operator buyout.",
                            "El acuerdo se cerró tras la compra del operador."
                          )}
                        {deal.status === "Reverted" &&
                          t(
                            lang,
                            "Deal closed after reverting to the dev.",
                            "El acuerdo se cerró tras la reversión al dev."
                          )}
                      </p>
                    )}

                    <div className="grid gap-3 sm:grid-cols-2">
                      <InsetSurface>
                        <p className="text-xs text-muted-foreground">
                          {t(lang, "Buyout unlocked", "Compra habilitada")}
                        </p>
                        <p className="mt-1 text-sm font-semibold text-foreground">
                          {projected.buyoutUnlocked
                            ? t(lang, "Yes (unlocked)", "Sí (desbloqueada)")
                            : t(
                                lang,
                                `No (${Math.max(0, deal.requiredStreak - projected.streak)} left)`,
                                `No (faltan ${Math.max(0, deal.requiredStreak - projected.streak)} períodos)`
                              )}
                        </p>
                      </InsetSurface>
                      <InsetSurface>
                        <p className="text-xs text-muted-foreground">
                          {t(
                            lang,
                            "Monthly rev (streak)",
                            "Ingreso mensual (racha)"
                          )}
                        </p>
                        <p className="mt-1 text-sm font-semibold tabular-nums text-foreground">
                          {projected.monthlyRevenue !== null
                            ? `${formatUsdc(projected.monthlyRevenue, { lang })} USDC`
                            : t(
                                lang,
                                "Set on streak",
                                "Se fija al completar racha"
                              )}
                        </p>
                      </InsetSurface>
                    </div>
                  </CardContent>
                </Card>
              </>
            )}

            {/* Tabla clara de condiciones */}
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-baseline justify-between gap-2">
                <CardTitle>
                  {deal.status === "Open"
                    ? t(
                        lang,
                        `Published terms (v${deal.termsVersion})`,
                        `Condiciones publicadas (v${deal.termsVersion})`
                      )
                    : t(lang, "Agreed terms", "Condiciones pactadas")}
                </CardTitle>
                {deal.status === "Open" && (
                  <span className="text-xs text-muted-foreground">
                    {t(
                      lang,
                      "Anyone can sign as-is",
                      "Cualquiera puede firmar tal cual"
                    )}
                  </span>
                )}
              </CardHeader>
              <CardContent className="space-y-4">
                <TableContainer>
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead>{t(lang, "Rule", "Regla")}</TableHead>
                        <TableHead numeric>
                          {t(lang, "Value", "Valor")}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      <TableRow>
                        <TableCell className="text-muted-foreground">
                          {t(lang, "Net revenue split", "Reparto del neto")}
                        </TableCell>
                        <TableCell numeric className="font-semibold">
                          {formatBpsPercent(deal.splitDevBps, lang)} dev /{" "}
                          {formatBpsPercent(splitOpBps, lang)}{" "}
                          {t(lang, "operator", "operador")}
                        </TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="text-muted-foreground">
                          {t(lang, "Novate platform fee", "Comisión Novate")}
                        </TableCell>
                        <TableCell numeric>
                          {formatBpsPercent(deal.platformFeeBps, lang)}
                        </TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="text-muted-foreground">
                          {t(lang, "Goal per period", "Meta por período")}
                        </TableCell>
                        <TableCell numeric className="font-semibold">
                          {formatUsdc(deal.threshold, { lang })} USDC
                        </TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="text-muted-foreground">
                          {t(lang, "Required streak", "Racha requerida")}
                        </TableCell>
                        <TableCell numeric>
                          {deal.requiredStreak} {t(lang, "periods", "períodos")}
                        </TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="text-muted-foreground">
                          {t(lang, "Period duration", "Duración del período")}
                        </TableCell>
                        <TableCell numeric>
                          {formatDuration(deal.periodSecs, lang)}
                        </TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="text-muted-foreground">
                          {t(
                            lang,
                            "Inactivity timeout",
                            "Plazo máx. sin ventas"
                          )}
                        </TableCell>
                        <TableCell numeric>
                          {formatDuration(deal.inactivitySecs, lang)}
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </TableContainer>

                <FormulaBreakdown formula={deal.priceFormula} lang={lang} />
              </CardContent>
            </Card>

            {/* Partes y verificación */}
            <Card>
              <CardHeader>
                <CardTitle>
                  {IS_MOCK_MODE
                    ? t(lang, "Accounts & event history", "Partes e historial")
                    : t(
                        lang,
                        "Accounts & on-chain verification",
                        "Partes y verificación on-chain"
                      )}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2 text-sm">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-muted-foreground">Dev</span>
                    <span className="font-mono text-xs tabular-nums text-foreground">
                      {ellipsify(deal.dev, 8)}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-muted-foreground">
                      {t(lang, "Licensed operator", "Operador titular")}
                    </span>
                    <span
                      className={
                        deal.operator
                          ? "font-mono text-xs tabular-nums text-foreground"
                          : "text-xs text-muted-foreground"
                      }
                    >
                      {deal.operator
                        ? ellipsify(deal.operator, 8)
                        : t(lang, "Unassigned", "Sin asignar")}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-muted-foreground">
                      {t(lang, "Treasury", "Tesorería")}
                    </span>
                    <span className="font-mono text-xs tabular-nums text-foreground">
                      {ellipsify(deal.treasury, 8)}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-muted-foreground">USDC Mint</span>
                    <span className="font-mono text-xs tabular-nums text-foreground">
                      {ellipsify(deal.mint, 8)}
                    </span>
                  </div>
                </div>

                {IS_MOCK_MODE ? (
                  <div className="max-h-72 space-y-2 overflow-y-auto border-t border-border pt-4 pr-1">
                    {[...deal.events].reverse().map((ev) => (
                      <InsetSurface
                        key={ev.id}
                        className="space-y-1 p-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-foreground">
                            {ev.type}
                          </span>
                          <span className="font-mono tabular-nums text-muted-foreground">
                            {ellipsify(ev.actor, 4)}
                          </span>
                        </div>
                        {ev.amount !== undefined && (
                          <p className="font-medium tabular-nums text-foreground">
                            {formatUsdc(ev.amount, { lang })} USDC
                          </p>
                        )}
                        {ev.note && (
                          <p className="text-muted-foreground">{ev.note}</p>
                        )}
                        <p className="font-mono text-[11px] text-muted-foreground">
                          tx: {ev.signature}
                        </p>
                      </InsetSurface>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-3 border-t border-border pt-4 text-xs text-muted-foreground">
                    <p className="leading-relaxed">
                      {t(
                        lang,
                        "All totals and streak counters live on the deal PDA account on Solana.",
                        "Los totales y la racha se leen directamente de la cuenta PDA del acuerdo en Solana."
                      )}
                    </p>
                    <a
                      href={getExplorerUrl(`/address/${deal.id}`)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={buttonVariants({
                        variant: "secondary",
                        size: "sm",
                      })}
                    >
                      <span>
                        {t(lang, "Verify on Solana", "Verificar en Solana")}
                      </span>
                      <ExternalLink
                        size={13}
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    </a>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Columna derecha: panel fijo con la acción que corresponde a tu rol */}
          <aside className="space-y-4 lg:sticky lg:top-24">
            <Card>
              <CardHeader>
                <CardTitle>
                  {deal.status === "Open"
                    ? isDev
                      ? t(lang, "Your listing", "Tu publicación")
                      : t(lang, "Operate this project", "Operar este proyecto")
                    : deal.status === "Active"
                      ? t(lang, "Deal actions", "Acciones del acuerdo")
                      : t(lang, "Deal closed", "Acuerdo cerrado")}
                </CardTitle>
              </CardHeader>

              <CardContent className="space-y-4">
                <SigningStatusBanner phase={signing.phase} lang={lang} />

                {/* Estado Abierto */}
                {deal.status === "Open" && !identity.address && (
                  <div className="space-y-3">
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {t(
                        lang,
                        "Connecting your wallet is your login. Connect top-right to sign the published terms or propose custom terms privately to the dev.",
                        "Conectar tu wallet es tu inicio de sesión. Conectala arriba a la derecha para firmar lo publicado o proponer otras condiciones en privado al dev."
                      )}
                    </p>
                    <Button
                      type="button"
                      variant="primary"
                      size="md"
                      disabled
                      className="w-full"
                    >
                      {t(
                        lang,
                        "Connect wallet to sign",
                        "Conectá wallet para firmar"
                      )}
                    </Button>
                  </div>
                )}

                {deal.status === "Open" && identity.address && isDev && (
                  <div className="space-y-4">
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {t(
                        lang,
                        "You published this project. Edit terms or unpublish from My Listings, or review incoming offers in My Negotiations.",
                        "Vos publicaste este proyecto. Podés editar o despublicar desde Mis publicaciones, o revisar ofertas recibidas en Mis negociaciones."
                      )}
                    </p>
                    <div className="flex flex-col gap-2">
                      <Link
                        href="/mis-publicaciones"
                        className={`${buttonVariants({
                          variant: "primary",
                          size: "md",
                        })} w-full`}
                      >
                        {t(
                          lang,
                          "Manage in My Listings",
                          "Editar en Mis publicaciones"
                        )}
                      </Link>
                      <Link
                        href="/mis-negociaciones"
                        className={`${buttonVariants({
                          variant: "secondary",
                          size: "md",
                        })} w-full`}
                      >
                        {t(
                          lang,
                          `My Negotiations (${devIncomingCount})`,
                          `Mis negociaciones (${devIncomingCount})`
                        )}
                      </Link>
                    </div>
                    <div className="space-y-1.5 border-t border-border pt-3">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled
                        title={nonActivePaymentButtonReason(deal.status, lang)}
                        className="w-full"
                      >
                        {t(lang, "Copy payment button", "Copiar botón de pago")}
                      </Button>
                      <p className="text-xs text-muted-foreground">
                        {nonActivePaymentButtonReason(deal.status, lang)}
                      </p>
                    </div>
                  </div>
                )}

                {deal.status === "Open" &&
                  identity.address &&
                  !isDev &&
                  myOperatorNegotiation && (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-foreground">
                          {t(
                            lang,
                            "Your private negotiation",
                            "Tu negociación privada"
                          )}
                        </p>
                        <StatusChip
                          tone={
                            myOperatorNegotiation.lastOfferBy === "Dev"
                              ? "waiting"
                              : "reverted"
                          }
                          label={
                            myOperatorNegotiation.lastOfferBy === "Dev"
                              ? t(
                                  lang,
                                  "Waiting for your response",
                                  "Espera tu respuesta"
                                )
                              : t(lang, "Waiting for dev", "Esperando al dev")
                          }
                        />
                      </div>

                      <InsetSurface className="space-y-3">
                        <div className="grid grid-cols-2 gap-3 text-xs">
                          <div>
                            <p className="text-muted-foreground">
                              {t(lang, "Proposed split", "Reparto ofertado")}
                            </p>
                            <p className="mt-0.5 font-semibold tabular-nums text-foreground">
                              {formatBpsPercent(
                                myOperatorNegotiation.splitDevBps,
                                lang
                              )}{" "}
                              dev /{" "}
                              {formatBpsPercent(
                                10_000 - myOperatorNegotiation.splitDevBps,
                                lang
                              )}{" "}
                              op.
                            </p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">
                              {t(lang, "Goal / period", "Meta / período")}
                            </p>
                            <p className="mt-0.5 font-semibold tabular-nums text-foreground">
                              {formatUsdc(myOperatorNegotiation.threshold, {
                                lang,
                              })}{" "}
                              USDC
                            </p>
                          </div>
                        </div>
                        <FormulaBreakdown
                          formula={myOperatorNegotiation.priceFormula}
                          lang={lang}
                        />
                      </InsetSurface>

                      <div className="flex flex-col gap-2">
                        {myOperatorNegotiation.lastOfferBy === "Dev" && (
                          <>
                            <Button
                              type="button"
                              variant="primary"
                              size="md"
                              loading={busyAction === "accept_neg"}
                              loadingText={
                                signingPhaseLabel(signing.phase, lang) ||
                                t(lang, "Accepting…", "Aceptando…")
                              }
                              disabled={isBusy}
                              onClick={handleAcceptNeg}
                              className="w-full"
                            >
                              {t(
                                lang,
                                "Accept dev counter-offer",
                                "Aceptar contraoferta"
                              )}
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="md"
                              disabled={isBusy}
                              onClick={() => {
                                setNegFormState(
                                  termsFormFromNegotiableTerms(
                                    myOperatorNegotiation
                                  )
                                );
                                setShowNegForm((v) => !v);
                              }}
                              className="w-full"
                            >
                              {t(lang, "Counter-offer", "Contraofertar")}
                            </Button>
                          </>
                        )}
                        <Button
                          type="button"
                          variant="outline-destructive"
                          size="md"
                          loading={busyAction === "close_neg"}
                          loadingText={
                            signingPhaseLabel(signing.phase, lang) ||
                            t(lang, "Closing…", "Cerrando…")
                          }
                          disabled={isBusy}
                          onClick={handleCloseNeg}
                          className="w-full"
                        >
                          {t(lang, "Close negotiation", "Cerrar negociación")}
                        </Button>
                      </div>

                      {showNegForm && negFormState && (
                        <InsetSurface className="space-y-4">
                          <NegotiableTermsFormFields
                            value={negFormState}
                            onChange={setNegFormState}
                            lang={lang}
                            compact
                          />
                          <div className="flex flex-wrap justify-end gap-2">
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => setShowNegForm(false)}
                            >
                              {t(lang, "Cancel", "Cancelar")}
                            </Button>
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              loading={busyAction === "counter_neg"}
                              loadingText={
                                signingPhaseLabel(signing.phase, lang) ||
                                t(lang, "Sending…", "Enviando…")
                              }
                              disabled={isBusy}
                              onClick={handleCounterNeg}
                            >
                              {t(
                                lang,
                                "Send counter-offer",
                                "Enviar contraoferta"
                              )}
                            </Button>
                          </div>
                        </InsetSurface>
                      )}

                      <div className="border-t border-border pt-3">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          loading={busyAction === "accept"}
                          loadingText={
                            signingPhaseLabel(signing.phase, lang) ||
                            t(lang, "Signing…", "Firmando…")
                          }
                          disabled={isBusy}
                          onClick={handleAcceptPublished}
                          className="w-full"
                        >
                          {t(
                            lang,
                            `Or sign published terms (v${deal.termsVersion})`,
                            `O firmar lo publicado (v${deal.termsVersion})`
                          )}
                        </Button>
                      </div>
                    </div>
                  )}

                {deal.status === "Open" &&
                  identity.address &&
                  !isDev &&
                  !myOperatorNegotiation && (
                    <div className="space-y-4">
                      <Button
                        type="button"
                        variant="primary"
                        size="lg"
                        loading={busyAction === "accept"}
                        loadingText={
                          signingPhaseLabel(signing.phase, lang) ||
                          t(lang, "Signing…", "Firmando…")
                        }
                        disabled={isBusy}
                        onClick={handleAcceptPublished}
                        className="w-full"
                      >
                        {t(
                          lang,
                          `Sign published terms (v${deal.termsVersion})`,
                          `Firmar lo publicado (v${deal.termsVersion})`
                        )}
                      </Button>

                      <div className="space-y-3 border-t border-border pt-4">
                        <div className="space-y-1">
                          <p className="text-sm font-semibold text-foreground">
                            {t(
                              lang,
                              "Propose different terms (private)",
                              "Proponer otras condiciones (privado)"
                            )}
                          </p>
                          <p className="text-xs leading-relaxed text-muted-foreground">
                            {t(
                              lang,
                              "Open a private terms-only negotiation with the dev. Doesn't affect the public listing.",
                              "Abrí una negociación privada de condiciones con el dev. No cambia la publicación."
                            )}
                          </p>
                        </div>

                        {!showNegForm ? (
                          <Button
                            type="button"
                            variant="secondary"
                            size="md"
                            disabled={isBusy}
                            onClick={() => {
                              setNegFormState(
                                termsFormFromNegotiableTerms(deal)
                              );
                              setShowNegForm(true);
                            }}
                            className="w-full"
                          >
                            {t(
                              lang,
                              "Open private negotiation",
                              "Abrir negociación privada"
                            )}
                          </Button>
                        ) : (
                          negFormState && (
                            <InsetSurface className="space-y-4">
                              <NegotiableTermsFormFields
                                value={negFormState}
                                onChange={setNegFormState}
                                lang={lang}
                                compact
                              />
                              <div className="flex flex-wrap justify-end gap-2">
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  disabled={isBusy}
                                  onClick={() => setShowNegForm(false)}
                                >
                                  {t(lang, "Cancel", "Cancelar")}
                                </Button>
                                <Button
                                  type="button"
                                  variant="primary"
                                  size="sm"
                                  loading={busyAction === "open_neg"}
                                  loadingText={
                                    signingPhaseLabel(signing.phase, lang) ||
                                    t(lang, "Sending…", "Enviando…")
                                  }
                                  disabled={isBusy}
                                  onClick={handleOpenNegotiation}
                                >
                                  {t(lang, "Send offer", "Enviar oferta")}
                                </Button>
                              </div>
                            </InsetSurface>
                          )
                        )}
                      </div>
                    </div>
                  )}

                {/* Estado Activo */}
                {deal.status === "Active" && (
                  <div className="space-y-5">
                    <div className="space-y-2">
                      <Link
                        href={`/checkout?id=${deal.id}`}
                        className={`${buttonVariants({
                          variant: "primary",
                          size: "lg",
                        })} w-full`}
                      >
                        <span>
                          {t(
                            lang,
                            "Open customer checkout",
                            "Abrir checkout cliente"
                          )}
                        </span>
                        <ArrowRight
                          size={16}
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                      </Link>
                      <Button
                        type="button"
                        variant="secondary"
                        size="md"
                        onClick={handleCopyCheckout}
                        className="w-full"
                      >
                        {copiedCheckout ? (
                          <Check size={15} strokeWidth={2} aria-hidden="true" />
                        ) : (
                          <Copy size={15} strokeWidth={2} aria-hidden="true" />
                        )}
                        <span>
                          {copiedCheckout
                            ? t(lang, "Link copied", "Link copiado")
                            : t(
                                lang,
                                "Copy checkout link",
                                "Copiar link checkout"
                              )}
                        </span>
                      </Button>

                      {isDev && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="md"
                          onClick={() => setShowPayButtonPanel((v) => !v)}
                          className="w-full"
                        >
                          {t(
                            lang,
                            "Copy payment button",
                            "Copiar botón de pago"
                          )}
                        </Button>
                      )}
                    </div>

                    {/* Compra (Operador) */}
                    <div className="space-y-3 border-t border-border pt-4">
                      <p className="text-sm font-semibold text-foreground">
                        {t(
                          lang,
                          "Buyout option (Operator)",
                          "Opción de compra (Operador)"
                        )}
                      </p>

                      {buyoutCalc.ok ? (
                        <InsetSurface className="space-y-1.5 text-xs">
                          <div className="flex justify-between gap-2">
                            <span className="text-muted-foreground">
                              {t(lang, "Agreed price", "Precio pactado")}
                            </span>
                            <span className="tabular-nums text-foreground">
                              {formatUsdc(buyoutCalc.breakdown.totalPrice, {
                                lang,
                              })}{" "}
                              USDC
                            </span>
                          </div>
                          {buyoutCalc.breakdown.paid > 0n && (
                            <div className="flex justify-between gap-2">
                              <span className="text-muted-foreground">
                                {t(lang, "Already paid", "Ya pagado")}
                              </span>
                              <span className="tabular-nums text-foreground">
                                {formatUsdc(buyoutCalc.breakdown.paid, {
                                  lang,
                                })}{" "}
                                USDC
                              </span>
                            </div>
                          )}
                          <div className="flex justify-between gap-2">
                            <span className="text-muted-foreground">
                              {t(lang, "Remaining", "Falta pagar")}
                            </span>
                            <span className="text-sm font-bold tabular-nums text-foreground">
                              {formatUsdc(buyoutCalc.breakdown.price, { lang })}{" "}
                              USDC
                            </span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-muted-foreground">
                              {t(lang, "Novate fee", "Comisión Novate")} (
                              {formatBpsPercent(deal.platformFeeBps, lang)})
                            </span>
                            <span className="tabular-nums text-muted-foreground">
                              {formatUsdc(buyoutCalc.breakdown.fee, { lang })}{" "}
                              USDC
                            </span>
                          </div>
                          <div className="flex justify-between gap-2 border-t border-border pt-1.5">
                            <span className="font-medium text-foreground">
                              {t(lang, "Dev receives", "Recibe el Dev")}
                            </span>
                            <span className="font-semibold tabular-nums text-accent-ink">
                              {formatUsdc(buyoutCalc.breakdown.devReceives, {
                                lang,
                              })}{" "}
                              USDC
                            </span>
                          </div>
                        </InsetSurface>
                      ) : (
                        <p className="rounded-xl border border-status-waiting-border bg-status-waiting-bg px-3.5 py-2.5 text-xs font-medium text-status-waiting-fg">
                          {buyoutCalc.error}
                        </p>
                      )}

                      {!isOperator && deal.operator && (
                        <InsetSurface className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                          <span>
                            {t(
                              lang,
                              `Only the licensed operator (${ellipsify(deal.operator, 4)}) can buy.`,
                              `Solo el operador titular (${ellipsify(deal.operator, 4)}) puede comprar.`
                            )}
                          </span>
                          {identity.source === "demo" && (
                            <button
                              type="button"
                              onClick={() =>
                                identity.setDemoWalletId(DEMO_WALLETS[1].id)
                              }
                              className="cursor-pointer font-semibold text-foreground underline"
                            >
                              {t(
                                lang,
                                "Switch to Operator",
                                "Cambiar a rol Operador"
                              )}
                            </button>
                          )}
                        </InsetSurface>
                      )}

                      <Button
                        type="button"
                        variant={isOperator ? "primary" : "secondary"}
                        size="md"
                        loading={busyAction === "buyout"}
                        loadingText={
                          signingPhaseLabel(signing.phase, lang) ||
                          t(lang, "Executing buyout…", "Ejecutando compra…")
                        }
                        disabled={
                          !projected.buyoutUnlocked ||
                          !isOperator ||
                          !buyoutCalc.ok ||
                          isBusy
                        }
                        onClick={handleBuyout}
                        className="w-full"
                      >
                        {buyoutCalc.ok
                          ? t(
                              lang,
                              `Buy project for ${formatUsdc(buyoutCalc.breakdown.price, { lang })} USDC`,
                              `Comprar producto por ${formatUsdc(buyoutCalc.breakdown.price, { lang })} USDC`
                            )
                          : t(
                              lang,
                              "Buyout not available",
                              "Compra no disponible"
                            )}
                      </Button>
                    </div>

                    {/* Reversión por falta de ventas */}
                    <div className="space-y-3 border-t border-border pt-4">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-sm font-semibold text-foreground">
                          {t(
                            lang,
                            "Inactivity revert",
                            "Reversión por falta de ventas"
                          )}
                        </p>
                        <span className="text-xs tabular-nums text-muted-foreground">
                          {formatDuration(deal.inactivitySecs, lang)}
                        </span>
                      </div>

                      <InsetSurface className="text-xs">
                        {projected.canRevert ? (
                          <span className="font-semibold text-status-danger-fg">
                            {t(
                              lang,
                              "Timeout reached: deal can be reverted to the dev.",
                              "Plazo vencido: el acuerdo ya puede revertirse al dev."
                            )}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">
                            {t(lang, "Time until revert:", "Tiempo restante:")}{" "}
                            <strong className="tabular-nums text-foreground">
                              {formatDuration(
                                projected.secondsUntilRevert,
                                lang
                              )}
                            </strong>
                          </span>
                        )}
                      </InsetSurface>

                      <Button
                        type="button"
                        variant="outline-destructive"
                        size="md"
                        loading={busyAction === "revert"}
                        loadingText={
                          signingPhaseLabel(signing.phase, lang) ||
                          t(lang, "Reverting…", "Revirtiendo…")
                        }
                        disabled={
                          !projected.canRevert || !identity.address || isBusy
                        }
                        onClick={handleRevert}
                        className="w-full"
                      >
                        {t(
                          lang,
                          "Revert deal to dev",
                          "Revertir acuerdo al dev"
                        )}
                      </Button>
                    </div>
                  </div>
                )}

                {/* Estados finales */}
                {deal.status === "Bought" && (
                  <div className="space-y-3">
                    <InsetSurface className="border-status-bought-border bg-status-bought-bg text-sm text-status-bought-fg">
                      <p className="font-semibold">
                        {deal.boughtPrice !== null
                          ? t(
                              lang,
                              `Buyout executed for ${formatUsdc(deal.boughtPrice, { lang })} USDC`,
                              `Compra ejecutada por ${formatUsdc(deal.boughtPrice, { lang })} USDC`
                            )
                          : t(lang, "Deal bought", "Acuerdo comprado")}
                      </p>
                      <p className="mt-1 text-xs opacity-90">
                        {t(
                          lang,
                          "The operator now owns the product and Novate's intervention ended.",
                          "El operador es dueño del producto y terminó la intervención de Novate."
                        )}
                      </p>
                    </InsetSurface>
                    <Link
                      href="/explorar"
                      className={`${buttonVariants({
                        variant: "secondary",
                        size: "md",
                      })} w-full`}
                    >
                      {t(
                        lang,
                        "Explore more projects",
                        "Explorar más proyectos"
                      )}
                    </Link>
                  </div>
                )}

                {deal.status === "Reverted" && (
                  <div className="space-y-3">
                    <InsetSurface className="border-status-reverted-border bg-status-reverted-bg text-sm text-status-reverted-fg">
                      <p className="font-semibold">
                        {t(lang, "Reverted to dev", "Revertido al dev")}
                      </p>
                      <p className="mt-1 text-xs opacity-90">
                        {t(
                          lang,
                          "Reverted: the operator lost the license and the product returned to the dev.",
                          "El acuerdo fue revertido: el operador perdió la licencia y el producto volvió al dev."
                        )}
                      </p>
                    </InsetSurface>
                    <Link
                      href="/explorar"
                      className={`${buttonVariants({
                        variant: "secondary",
                        size: "md",
                      })} w-full`}
                    >
                      {t(
                        lang,
                        "Explore more projects",
                        "Explorar más proyectos"
                      )}
                    </Link>
                  </div>
                )}
              </CardContent>
            </Card>
          </aside>
        </div>

        {isDev && deal.status === "Active" && showPayButtonPanel && (
          <PaymentButtonPanel dealId={deal.id} lang={lang} />
        )}
      </div>
    </NovateShell>
  );
}
