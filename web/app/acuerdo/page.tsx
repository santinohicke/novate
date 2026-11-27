"use client";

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
  type TermsFormState,
} from "../components/deal-ui";
import { NovateShell } from "../components/novate-shell";
import {
  PaymentButtonPanel,
  nonActivePaymentButtonReason,
} from "../components/payment-button-builder";
import { parseTransactionError } from "../lib/errors";
import { ellipsify } from "../lib/explorer";
import { t, useLanguage } from "../lib/i18n";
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
    <Suspense fallback={null}>
      <DealPanelPageContent />
    </Suspense>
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

  // Negociación privada del operador actual para este proyecto (punto 12: solo visible a sus partes).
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
        <div className="rounded-2xl border border-border-low bg-card p-8 text-center text-sm text-muted">
          {t(lang, "Loading project...", "Cargando proyecto...")}
        </div>
      </NovateShell>
    );
  }

  if (!deal) {
    return (
      <NovateShell>
        <div className="space-y-3 rounded-2xl border border-border-low bg-card p-8 text-center">
          <h1 className="text-lg font-bold">
            {t(lang, "Project not found", "Proyecto no encontrado")}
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

  const projected = projectDealState(deal, nowSec);
  const buyoutCalc = calculateBuyout(deal, projected.monthlyRevenue);
  const splitOpBps = 10_000 - deal.splitDevBps;

  const isDev =
    identity.address != null && identity.address === deal.dev;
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
      const res = await client.acceptDeal(
        deal.id,
        identity.address,
        deal.termsVersion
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
      toast.error(parsed.error ?? t(lang, "Invalid terms.", "Condiciones inválidas."));
      return;
    }
    setBusyAction("open_neg");
    try {
      const res = await client.openNegotiation(
        deal.id,
        parsed.terms,
        identity.address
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
      const res = await client.acceptNegotiation(
        myOperatorNegotiation.id,
        identity.address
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
      toast.error(parsed.error ?? t(lang, "Invalid terms.", "Condiciones inválidas."));
      return;
    }
    setBusyAction("counter_neg");
    try {
      const res = await client.counterOffer(
        myOperatorNegotiation.id,
        parsed.terms,
        identity.address
      );
      setShowNegForm(false);
      toast.success(
        t(lang, "Counter-offer sent.", "Contraoferta enviada."),
        { description: explorerDescription(res.signature) }
      );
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
      const res = await client.closeNegotiation(
        myOperatorNegotiation.id,
        identity.address
      );
      setShowNegForm(false);
      toast.success(
        t(lang, "Negotiation closed.", "Negociación cerrada."),
        { description: explorerDescription(res.signature) }
      );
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
      const res = await client.buyoutDeal(deal.id, identity.address);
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
      const res = await client.revertDeal(deal.id, identity.address);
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
        {/* Portada grande + cabecera */}
        <section className="overflow-hidden rounded-2xl border border-border-low bg-card">
          <CoverImage src={deal.imageUrl} alt={deal.productName} size="detail" />

          <div className="flex flex-wrap items-start justify-between gap-4 p-6">
            <div className="max-w-2xl space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-black tracking-tight md:text-3xl">
                  {deal.productName}
                </h1>
                <StatusBadge status={deal.status} lang={lang} />
                <CategoryBadge category={deal.category} lang={lang} />
                <span className="rounded-md border border-border-low bg-cream/60 px-2 py-0.5 font-mono text-xs font-semibold">
                  v{deal.termsVersion}
                </span>
                {projected.buyoutUnlocked && deal.status === "Active" && (
                  <span className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-300">
                    {t(lang, "Buyout unlocked", "Compra habilitada")}
                  </span>
                )}
              </div>

              {deal.description && (
                <p className="text-sm leading-relaxed text-foreground/90">
                  {deal.description}
                </p>
              )}

              <a
                href={deal.productUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block text-sm text-muted underline underline-offset-2 hover:text-foreground"
              >
                {deal.productUrl} ↗
              </a>

              <p className="font-mono text-xs text-muted">
                #{deal.dealId.toString()} · {ellipsify(deal.id, 8)}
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
                      {t(lang, "Verify on Solana", "Verificar en Solana")}
                    </a>
                  </>
                )}
              </p>
            </div>

            <div className="flex flex-col items-end gap-1.5">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void refresh()}
                  className="cursor-pointer rounded-xl border border-border-low bg-card px-3.5 py-2.5 text-xs font-semibold transition hover:bg-cream"
                >
                  {t(lang, "Refresh", "Actualizar")}
                </button>

                {deal.status === "Open" && !isDev && (
                  <button
                    type="button"
                    disabled={busyAction !== null || !identity.address}
                    onClick={handleAcceptPublished}
                    className="cursor-pointer rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:pointer-events-none disabled:opacity-50"
                  >
                    {busyAction === "accept"
                      ? t(lang, "Signing...", "Firmando...")
                      : !identity.address
                        ? t(lang, "Connect wallet to sign", "Conectá wallet para firmar")
                        : t(
                            lang,
                            `Sign published terms (v${deal.termsVersion})`,
                            `Firmar lo publicado (v${deal.termsVersion})`
                          )}
                  </button>
                )}

                {isDev &&
                  (deal.status === "Active" ? (
                    <button
                      type="button"
                      onClick={() => setShowPayButtonPanel((v) => !v)}
                      className="cursor-pointer rounded-xl border border-border-low bg-cream/60 px-3.5 py-2.5 text-xs font-semibold transition hover:bg-cream"
                    >
                      {t(lang, "Copy payment button", "Copiar botón de pago")}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      title={nonActivePaymentButtonReason(deal.status, lang)}
                      className="cursor-not-allowed rounded-xl border border-border-low bg-cream/40 px-3.5 py-2.5 text-xs font-semibold text-muted opacity-60"
                    >
                      {t(lang, "Copy payment button", "Copiar botón de pago")}
                    </button>
                  ))}

                {deal.status === "Active" && (
                  <>
                    <button
                      type="button"
                      onClick={handleCopyCheckout}
                      className="cursor-pointer rounded-xl border border-border-low bg-cream/60 px-3.5 py-2.5 text-xs font-semibold transition hover:bg-cream"
                    >
                      {copiedCheckout
                        ? t(lang, "Link copied", "Link copiado")
                        : t(lang, "Copy checkout link", "Copiar link checkout")}
                    </button>
                    <Link
                      href={`/checkout?id=${deal.id}`}
                      className="rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground transition hover:bg-primary/90"
                    >
                      {t(lang, "Open customer checkout →", "Abrir checkout cliente →")}
                    </Link>
                  </>
                )}
              </div>
              {isDev && deal.status !== "Active" && (
                <p className="text-[11px] text-muted">
                  {nonActivePaymentButtonReason(deal.status, lang)}
                </p>
              )}
            </div>
          </div>
        </section>

        {isDev && deal.status === "Active" && showPayButtonPanel && (
          <PaymentButtonPanel dealId={deal.id} lang={lang} />
        )}

        {/* Publicado: condiciones vigentes + negociación privada (solo para las dos partes, punto 12) */}
        {deal.status === "Open" && (
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="space-y-4 rounded-2xl border border-border-low bg-card p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold uppercase tracking-wide text-muted">
                  {t(
                    lang,
                    `Published terms (v${deal.termsVersion})`,
                    `Condiciones publicadas (v${deal.termsVersion})`
                  )}
                </h2>
                <span className="text-xs text-muted">
                  {t(lang, "Anyone can sign as-is", "Cualquiera puede firmar tal cual")}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-xl border border-border-low bg-cream/35 p-4 text-xs">
                <div>
                  <p className="text-muted">
                    {t(lang, "Net split", "Reparto del neto")}
                  </p>
                  <p className="mt-0.5 font-semibold">
                    {formatBpsPercent(deal.splitDevBps, lang)} dev /{" "}
                    {formatBpsPercent(splitOpBps, lang)}{" "}
                    {t(lang, "operator", "operador")}
                  </p>
                </div>
                <div>
                  <p className="text-muted">
                    {t(lang, "Goal per period", "Meta por período")}
                  </p>
                  <p className="mt-0.5 font-mono font-semibold">
                    {formatUsdc(deal.threshold, { lang })} USDC
                  </p>
                </div>
                <div>
                  <p className="text-muted">
                    {t(lang, "Required streak", "Racha requerida")}
                  </p>
                  <p className="mt-0.5 font-semibold">
                    {deal.requiredStreak}{" "}
                    {t(lang, "periods", "períodos")}
                  </p>
                </div>
                <div>
                  <p className="text-muted">
                    {t(lang, "Period / Inactivity", "Período / Sin ventas")}
                  </p>
                  <p className="mt-0.5 font-semibold">
                    {formatDuration(deal.periodSecs, lang)} /{" "}
                    {formatDuration(deal.inactivitySecs, lang)}
                  </p>
                </div>
              </div>

              <FormulaBreakdown formula={deal.priceFormula} lang={lang} />
            </section>

            {/* Sección privada de negociación: solo aparece si hay wallet conectada */}
            <section className="space-y-4 rounded-2xl border border-border-low bg-card p-6">
              {!identity.address ? (
                <div className="space-y-2">
                  <h2 className="text-sm font-bold uppercase tracking-wide text-muted">
                    {t(lang, "Want to operate this project?", "¿Querés operar este proyecto?")}
                  </h2>
                  <p className="text-xs leading-relaxed text-muted">
                    {t(
                      lang,
                      "Connecting your wallet is your login. Connect top-right to sign the published terms or propose custom terms privately to the dev.",
                      "Conectar tu wallet es tu inicio de sesión. Conectala arriba a la derecha para firmar lo publicado o proponer otras condiciones en privado al dev."
                    )}
                  </p>
                </div>
              ) : isDev ? (
                <div className="space-y-3">
                  <h2 className="text-sm font-bold uppercase tracking-wide text-muted">
                    {t(lang, "Your listing actions", "Acciones de tu publicación")}
                  </h2>
                  <p className="text-xs text-muted">
                    {t(
                      lang,
                      "You published this project. You can edit terms or unpublish from My Listings, or review incoming offers in My Negotiations.",
                      "Vos publicaste este proyecto. Podés editar o despublicar desde Mis publicaciones, o revisar ofertas recibidas en Mis negociaciones."
                    )}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Link
                      href="/mis-publicaciones"
                      className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
                    >
                      {t(lang, "Manage in My Listings", "Editar en Mis publicaciones")}
                    </Link>
                    <Link
                      href="/mis-negociaciones"
                      className="rounded-xl border border-border-low bg-cream/60 px-4 py-2 text-xs font-semibold"
                    >
                      {t(
                        lang,
                        `My Negotiations (${devIncomingCount})`,
                        `Mis negociaciones (${devIncomingCount})`
                      )}
                    </Link>
                  </div>
                </div>
              ) : myOperatorNegotiation ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-bold uppercase tracking-wide text-muted">
                      {t(
                        lang,
                        "Your private negotiation",
                        "Tu negociación privada"
                      )}
                    </h2>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        myOperatorNegotiation.lastOfferBy === "Dev"
                          ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                          : "border-border-low bg-cream/60 text-muted"
                      }`}
                    >
                      {myOperatorNegotiation.lastOfferBy === "Dev"
                        ? t(lang, "Waiting for your response", "Espera tu respuesta")
                        : t(lang, "Waiting for dev", "Esperando al dev")}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 rounded-xl border border-border-low bg-cream/35 p-3 text-xs">
                    <div>
                      <p className="text-muted">
                        {t(lang, "Proposed split", "Reparto ofertado")}
                      </p>
                      <p className="font-semibold">
                        {formatBpsPercent(myOperatorNegotiation.splitDevBps, lang)}{" "}
                        dev /{" "}
                        {formatBpsPercent(
                          10_000 - myOperatorNegotiation.splitDevBps,
                          lang
                        )}{" "}
                        op.
                      </p>
                    </div>
                    <div>
                      <p className="text-muted">
                        {t(lang, "Goal / period", "Meta / período")}
                      </p>
                      <p className="font-mono font-semibold">
                        {formatUsdc(myOperatorNegotiation.threshold, { lang })}{" "}
                        USDC
                      </p>
                    </div>
                  </div>

                  <FormulaBreakdown
                    formula={myOperatorNegotiation.priceFormula}
                    lang={lang}
                  />

                  <div className="flex flex-wrap gap-2">
                    {myOperatorNegotiation.lastOfferBy === "Dev" && (
                      <>
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={handleAcceptNeg}
                          className="cursor-pointer rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                        >
                          {busyAction === "accept_neg"
                            ? t(lang, "Accepting...", "Aceptando...")
                            : t(lang, "Accept dev counter-offer", "Aceptar contraoferta")}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setNegFormState(
                              termsFormFromNegotiableTerms(
                                myOperatorNegotiation
                              )
                            );
                            setShowNegForm((v) => !v);
                          }}
                          className="cursor-pointer rounded-xl border border-border-low bg-cream/60 px-3.5 py-2 text-xs font-semibold"
                        >
                          {t(lang, "Counter-offer", "Contraofertar")}
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleCloseNeg}
                      className="cursor-pointer rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2 text-xs font-semibold text-destructive"
                    >
                      {t(lang, "Close negotiation", "Cerrar negociación")}
                    </button>
                  </div>

                  {showNegForm && negFormState && (
                    <div className="space-y-4 rounded-xl border border-border bg-background/70 p-4">
                      <NegotiableTermsFormFields
                        value={negFormState}
                        onChange={setNegFormState}
                        lang={lang}
                        compact
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowNegForm(false)}
                          className="cursor-pointer rounded-xl border border-border-low px-3 py-1.5 text-xs font-semibold"
                        >
                          {t(lang, "Cancel", "Cancelar")}
                        </button>
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={handleCounterNeg}
                          className="cursor-pointer rounded-xl bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground"
                        >
                          {t(lang, "Send counter-offer", "Enviar contraoferta")}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="space-y-1">
                    <h2 className="text-sm font-bold uppercase tracking-wide text-muted">
                      {t(
                        lang,
                        "Propose different terms (private)",
                        "Proponer otras condiciones (privado)"
                      )}
                    </h2>
                    <p className="text-xs text-muted">
                      {t(
                        lang,
                        "Open a private terms-only negotiation with the dev. Doesn't affect the public listing.",
                        "Abrí una negociación privada de condiciones con el dev. No cambia la publicación."
                      )}
                    </p>
                  </div>

                  {!showNegForm ? (
                    <button
                      type="button"
                      onClick={() => {
                        setNegFormState(termsFormFromNegotiableTerms(deal));
                        setShowNegForm(true);
                      }}
                      className="cursor-pointer rounded-xl border border-border-low bg-cream/60 px-4 py-2.5 text-xs font-semibold transition hover:bg-cream"
                    >
                      {t(lang, "Open private negotiation", "Abrir negociación privada")}
                    </button>
                  ) : (
                    negFormState && (
                      <div className="space-y-4 rounded-xl border border-border bg-background/70 p-4">
                        <NegotiableTermsFormFields
                          value={negFormState}
                          onChange={setNegFormState}
                          lang={lang}
                          compact
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setShowNegForm(false)}
                            className="cursor-pointer rounded-xl border border-border-low px-3 py-2 text-xs font-semibold"
                          >
                            {t(lang, "Cancel", "Cancelar")}
                          </button>
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={handleOpenNegotiation}
                            className="cursor-pointer rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                          >
                            {busyAction === "open_neg"
                              ? t(lang, "Sending offer...", "Enviando oferta...")
                              : t(lang, "Send offer", "Enviar oferta")}
                          </button>
                        </div>
                      </div>
                    )
                  )}
                </div>
              )}
            </section>
          </div>
        )}

        {/* Métricas de acuerdo en marcha o finalizado */}
        {deal.status !== "Open" && (
          <>
            <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <div className="rounded-2xl border border-border-low bg-card p-4">
                <p className="text-xs text-muted">
                  {t(lang, "Total billed", "Total facturado (cobros)")}
                </p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
                  {formatUsdc(deal.totalPaid, { lang })}{" "}
                  <span className="text-xs font-normal text-muted">USDC</span>
                </p>
              </div>
              <div className="rounded-2xl border border-border-low bg-card p-4">
                <p className="text-xs text-muted">
                  {t(lang, "Dev received", "Dev cobrado (total)")}
                </p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {formatUsdc(deal.totalDev, { lang })}{" "}
                  <span className="text-xs font-normal text-muted">USDC</span>
                </p>
              </div>
              <div className="rounded-2xl border border-border-low bg-card p-4">
                <p className="text-xs text-muted">
                  {t(lang, "Operator received", "Operador cobrado (total)")}
                </p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-sky-600 dark:text-sky-400">
                  {formatUsdc(deal.totalOperator, { lang })}{" "}
                  <span className="text-xs font-normal text-muted">USDC</span>
                </p>
              </div>
              <div className="rounded-2xl border border-border-low bg-card p-4">
                <p className="text-xs text-muted">
                  {t(lang, "Platform", "Plataforma")} (
                  {formatBpsPercent(deal.platformFeeBps, lang)})
                </p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
                  {formatUsdc(deal.totalPlatform, { lang })}{" "}
                  <span className="text-xs font-normal text-muted">USDC</span>
                </p>
              </div>
            </section>

            <div className="grid gap-6 lg:grid-cols-2">
              <section className="space-y-5 rounded-2xl border border-border-low bg-card p-6">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold uppercase tracking-wide text-muted">
                    {t(lang, "Streak & periods", "Racha y períodos")}
                  </h2>
                  <span className="font-mono text-xs font-semibold">
                    {projected.streak} / {deal.requiredStreak}{" "}
                    {t(lang, "completed", "cumplidos")}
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
                        {t(lang, "Current period", "Período en curso")} (#
                        {projected.currentPeriodIndex + 1})
                      </span>
                      <span className="font-mono text-muted">
                        {t(lang, "Closes in", "Cierra en")}{" "}
                        {formatDuration(projected.secondsLeftInPeriod, lang)}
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
                        {t(lang, "Collected:", "Recaudado:")}{" "}
                        {formatUsdc(projected.currentPeriodRevenue, { lang })}{" "}
                        USDC
                      </span>
                      <span className="text-muted">
                        {t(lang, "Goal:", "Meta:")}{" "}
                        {formatUsdc(deal.threshold, { lang })} USDC
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-muted">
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

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl border border-border-low p-3">
                    <p className="text-muted">
                      {t(lang, "Buyout unlocked", "Compra habilitada")}
                    </p>
                    <p className="mt-1 font-semibold">
                      {projected.buyoutUnlocked
                        ? t(lang, "Yes (unlocked)", "Sí (desbloqueada)")
                        : t(
                            lang,
                            `No (${Math.max(0, deal.requiredStreak - projected.streak)} left)`,
                            `No (faltan ${Math.max(0, deal.requiredStreak - projected.streak)} períodos)`
                          )}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border-low p-3">
                    <p className="text-muted">
                      {t(lang, "Monthly rev (streak)", "Ingreso mensual (racha)")}
                    </p>
                    <p className="mt-1 font-mono font-semibold">
                      {projected.monthlyRevenue !== null
                        ? `${formatUsdc(projected.monthlyRevenue, { lang })} USDC`
                        : t(lang, "Set on streak", "Se fija al completar racha")}
                    </p>
                  </div>
                </div>
              </section>

              <section className="space-y-4">
                {/* Buyout card */}
                <div className="space-y-4 rounded-2xl border border-border-low bg-card p-6">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold uppercase tracking-wide text-muted">
                      {t(lang, "Buyout option (Operator)", "Opción de compra (Operador)")}
                    </h2>
                    {deal.status === "Bought" && (
                      <span className="text-xs font-semibold text-purple-600 dark:text-purple-300">
                        {t(lang, "Bought", "Comprado")}
                      </span>
                    )}
                  </div>

                  <FormulaBreakdown formula={deal.priceFormula} lang={lang} />

                  {deal.status === "Bought" && deal.boughtPrice !== null && (
                    <div className="space-y-1 rounded-xl border border-purple-500/30 bg-purple-500/10 p-3 text-xs">
                      <p className="font-semibold text-purple-700 dark:text-purple-300">
                        {t(
                          lang,
                          `Buyout executed for ${formatUsdc(deal.boughtPrice, { lang })} USDC`,
                          `Compra ejecutada por ${formatUsdc(deal.boughtPrice, { lang })} USDC`
                        )}
                      </p>
                      <p className="text-muted">
                        {t(
                          lang,
                          "The operator now owns the product and Novate's intervention ended.",
                          "El operador es dueño del producto y terminó la intervención de Novate."
                        )}
                      </p>
                    </div>
                  )}

                  {deal.status === "Active" && (
                    <>
                      {buyoutCalc.ok ? (
                        <div className="space-y-1.5 rounded-xl border border-border-low bg-cream/40 p-4 text-xs">
                          <div className="flex justify-between">
                            <span className="text-muted">
                              {t(lang, "Agreed price", "Precio pactado")}
                            </span>
                            <span className="font-mono text-sm tabular-nums">
                              {formatUsdc(buyoutCalc.breakdown.totalPrice, { lang })}{" "}
                              USDC
                            </span>
                          </div>
                          {buyoutCalc.breakdown.paid > 0n && (
                            <div className="flex justify-between">
                              <span className="text-muted">
                                {t(lang, "Already paid", "Ya pagado")}
                              </span>
                              <span className="font-mono text-sm tabular-nums">
                                {formatUsdc(buyoutCalc.breakdown.paid, { lang })}{" "}
                                USDC
                              </span>
                            </div>
                          )}
                          <div className="flex justify-between">
                            <span className="text-muted">
                              {t(lang, "Remaining", "Falta pagar")}
                            </span>
                            <span className="font-mono text-sm font-bold tabular-nums">
                              {formatUsdc(buyoutCalc.breakdown.price, { lang })}{" "}
                              USDC
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted">
                              {t(lang, "Novate fee", "Comisión Novate")} (
                              {formatBpsPercent(deal.platformFeeBps, lang)})
                            </span>
                            <span className="font-mono tabular-nums">
                              {formatUsdc(buyoutCalc.breakdown.fee, { lang })} USDC
                            </span>
                          </div>
                          <div className="flex justify-between border-t border-border-low pt-1.5">
                            <span className="font-medium">
                              {t(lang, "Dev receives", "Recibe el Dev")}
                            </span>
                            <span className="font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                              {formatUsdc(buyoutCalc.breakdown.devReceives, { lang })}{" "}
                              USDC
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
                              className="cursor-pointer font-semibold text-foreground underline underline-offset-2"
                            >
                              {t(lang, "Switch to Operator", "Cambiar a rol Operador")}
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
                          ? t(lang, "Executing buyout...", "Ejecutando compra...")
                          : buyoutCalc.ok
                            ? t(
                                lang,
                                `Buy project for ${formatUsdc(buyoutCalc.breakdown.price, { lang })} USDC`,
                                `Comprar producto por ${formatUsdc(buyoutCalc.breakdown.price, { lang })} USDC`
                              )
                            : t(lang, "Buyout not available", "Compra no disponible")}
                      </button>
                    </>
                  )}
                </div>

                {/* Revert card */}
                <div className="space-y-3 rounded-2xl border border-border-low bg-card p-6">
                  <h2 className="text-sm font-bold uppercase tracking-wide text-muted">
                    {t(lang, "Inactivity revert", "Reversión por falta de ventas")}
                  </h2>
                  <p className="text-xs text-muted">
                    {t(lang, "Max inactivity:", "Plazo máximo sin ventas:")}{" "}
                    <span className="font-semibold text-foreground">
                      {formatDuration(deal.inactivitySecs, lang)}
                    </span>
                  </p>

                  {deal.status === "Active" && (
                    <>
                      <div className="rounded-xl border border-border-low bg-cream/35 px-3.5 py-2.5 text-xs">
                        {projected.canRevert ? (
                          <span className="font-semibold text-rose-600 dark:text-rose-400">
                            {t(
                              lang,
                              "Timeout reached: deal can be reverted to the dev.",
                              "Plazo vencido: el acuerdo ya puede revertirse al dev."
                            )}
                          </span>
                        ) : (
                          <span>
                            {t(lang, "Time until revert:", "Tiempo restante:")}{" "}
                            <strong className="font-mono">
                              {formatDuration(projected.secondsUntilRevert, lang)}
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
                          ? t(lang, "Reverting...", "Revirtiendo...")
                          : t(lang, "Revert deal to dev", "Revertir acuerdo al dev")}
                      </button>
                    </>
                  )}

                  {deal.status === "Reverted" && (
                    <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs font-semibold text-rose-700 dark:text-rose-300">
                      {t(
                        lang,
                        "Reverted: the operator lost the license and the product returned to the dev.",
                        "El acuerdo fue revertido: el operador perdió la licencia y el producto volvió al dev."
                      )}
                    </p>
                  )}
                </div>
              </section>
            </div>
          </>
        )}

        {/* Partes, reglas e historial */}
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="space-y-3 rounded-2xl border border-border-low bg-card p-6 text-xs">
            <h2 className="text-sm font-bold uppercase tracking-wide text-muted">
              {t(lang, "Accounts & terms", "Partes y reglas")}
            </h2>
            <div className="space-y-2">
              <div className="flex justify-between gap-2">
                <span className="text-muted">Dev</span>
                <span className="font-mono">{ellipsify(deal.dev, 8)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted">
                  {t(lang, "Licensed operator", "Operador titular")}
                </span>
                <span className="font-mono">
                  {deal.operator
                    ? ellipsify(deal.operator, 8)
                    : t(lang, "Unassigned", "Sin asignar")}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted">Treasury</span>
                <span className="font-mono">{ellipsify(deal.treasury, 8)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted">USDC Mint</span>
                <span className="font-mono">{ellipsify(deal.mint, 8)}</span>
              </div>
            </div>
          </section>

          <section className="space-y-3 rounded-2xl border border-border-low bg-card p-6">
            <h2 className="text-sm font-bold uppercase tracking-wide text-muted">
              {IS_MOCK_MODE
                ? t(lang, "Event history", "Historial de eventos")
                : t(lang, "On-chain verification", "Verificación on-chain")}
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
                        {ev.type}
                      </span>
                      <span className="font-mono text-[11px] text-muted">
                        {ellipsify(ev.actor, 4)}
                      </span>
                    </div>
                    {ev.amount !== undefined && (
                      <p className="font-mono">
                        {formatUsdc(ev.amount, { lang })} USDC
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
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border-low bg-cream/60 px-3.5 py-2 font-semibold text-foreground transition hover:bg-cream"
                >
                  {t(lang, "Verify on Solana", "Verificar en Solana")} ↗
                </a>
              </div>
            )}
          </section>
        </div>
      </div>
    </NovateShell>
  );
}
