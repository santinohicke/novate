"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useCluster } from "../components/cluster-context";
import {
  NegotiableTermsFormFields,
  parseTermsFormState,
  termsFormFromNegotiableTerms,
  type TermsFormState,
} from "../components/deal-ui";
import { NovateShell } from "../components/novate-shell";
import { parseTransactionError } from "../lib/errors";
import { ellipsify } from "../lib/explorer";
import { t, useLanguage } from "../lib/i18n";
import {
  IS_MOCK_MODE,
  arePriceFormulasEqual,
  formatBpsPercent,
  formatDuration,
  formatUsdc,
  formulaLabel,
  useActiveIdentity,
  useNovateClient,
  useNovateDealsState,
  useNovateNegotiationsState,
  type Deal,
  type Negotiation,
} from "../lib/novate";

function OfferComparisonTable({
  negotiation,
  deal,
  lang,
}: {
  negotiation: Negotiation;
  deal: Deal | undefined;
  lang: "en" | "es";
}) {
  const opOfferPct = formatBpsPercent(10_000 - negotiation.splitDevBps, lang);
  const opDealPct = deal
    ? formatBpsPercent(10_000 - deal.splitDevBps, lang)
    : "—";

  const rows = [
    {
      label: t(lang, "Split (Dev / Op)", "Reparto (Dev / Op)"),
      offer: `${formatBpsPercent(negotiation.splitDevBps, lang)} / ${opOfferPct}`,
      published: deal
        ? `${formatBpsPercent(deal.splitDevBps, lang)} / ${opDealPct}`
        : "—",
      differs: deal ? negotiation.splitDevBps !== deal.splitDevBps : false,
    },
    {
      label: t(lang, "Goal / period", "Meta / período"),
      offer: `${formatUsdc(negotiation.threshold, { minDecimals: 0, lang })} USDC`,
      published: deal
        ? `${formatUsdc(deal.threshold, { minDecimals: 0, lang })} USDC`
        : "—",
      differs: deal ? negotiation.threshold !== deal.threshold : false,
    },
    {
      label: t(lang, "Required streak", "Racha requerida"),
      offer: `${negotiation.requiredStreak} ${t(lang, "periods", "períodos")}`,
      published: deal
        ? `${deal.requiredStreak} ${t(lang, "periods", "períodos")}`
        : "—",
      differs: deal ? negotiation.requiredStreak !== deal.requiredStreak : false,
    },
    {
      label: t(lang, "Period / Inactivity", "Período / Sin ventas"),
      offer: `${formatDuration(negotiation.periodSecs, lang)} / ${formatDuration(negotiation.inactivitySecs, lang)}`,
      published: deal
        ? `${formatDuration(deal.periodSecs, lang)} / ${formatDuration(deal.inactivitySecs, lang)}`
        : "—",
      differs: deal
        ? negotiation.periodSecs !== deal.periodSecs ||
          negotiation.inactivitySecs !== deal.inactivitySecs
        : false,
    },
    {
      label: t(lang, "Buyout formula", "Fórmula de compra"),
      offer: formulaLabel(negotiation.priceFormula, lang),
      published: deal ? formulaLabel(deal.priceFormula, lang) : "—",
      differs: deal
        ? !arePriceFormulasEqual(negotiation.priceFormula, deal.priceFormula)
        : false,
    },
  ];

  return (
    <div className="overflow-hidden rounded-xl border border-border-low">
      <table className="w-full text-left text-xs">
        <thead className="bg-cream/60 text-muted">
          <tr>
            <th className="px-3 py-2 font-medium">
              {t(lang, "Term", "Condición")}
            </th>
            <th className="px-3 py-2 font-medium">
              {t(lang, "Latest offer", "Última oferta")}
            </th>
            <th className="px-3 py-2 font-medium">
              {deal
                ? `${t(lang, "Published", "Publicación")} (v${deal.termsVersion})`
                : t(lang, "Published", "Publicación")}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-low">
          {rows.map((r) => (
            <tr
              key={r.label}
              className={
                r.differs ? "bg-amber-500/5" : undefined
              }
            >
              <td className="px-3 py-2 font-medium text-muted">{r.label}</td>
              <td
                className={`px-3 py-2 font-mono ${
                  r.differs ? "font-bold text-amber-600 dark:text-amber-300" : ""
                }`}
              >
                {r.offer}
              </td>
              <td className="px-3 py-2 font-mono text-muted">{r.published}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function NegotiationCard({
  neg,
  deal,
  role,
  lang,
  busyId,
  onAccept,
  onCounter,
  onClose,
}: {
  neg: Negotiation;
  deal: Deal | undefined;
  role: "Dev" | "Operator";
  lang: "en" | "es";
  busyId: string | null;
  onAccept: (neg: Negotiation) => Promise<void>;
  onCounter: (neg: Negotiation, form: TermsFormState) => Promise<boolean>;
  onClose: (neg: Negotiation) => Promise<void>;
}) {
  const [counterOpen, setCounterOpen] = useState(false);
  const [counterForm, setCounterForm] = useState<TermsFormState>(() =>
    termsFormFromNegotiableTerms(neg)
  );

  const isExpired = !deal || deal.status !== "Open";
  const isMyTurn = !isExpired && neg.lastOfferBy !== role;
  const counterparty = role === "Dev" ? neg.operator : neg.dev;
  const isBusy = busyId === neg.id;

  return (
    <article
      className={`space-y-4 rounded-2xl border bg-card p-5 ${
        isMyTurn
          ? "border-primary/50 ring-1 ring-primary/15"
          : "border-border-low"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold">
              {deal
                ? deal.productName
                : `${t(lang, "Unpublished project", "Proyecto despublicado")} #${neg.dealNumericId.toString()}`}
            </h3>

            {isExpired ? (
              <span className="inline-flex items-center rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-rose-600 dark:text-rose-300">
                {t(lang, "Expired", "Vencida")}
              </span>
            ) : isMyTurn ? (
              <span className="inline-flex items-center rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                {t(lang, "Waiting for your response", "Espera tu respuesta")}
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full border border-border-low bg-cream/60 px-2.5 py-0.5 text-[11px] font-semibold text-muted">
                {t(lang, "Waiting for counterparty", "Esperando respuesta")}
              </span>
            )}
          </div>

          <p className="font-mono text-xs text-muted">
            {role === "Dev"
              ? `${t(lang, "Operator:", "Operador:")} ${ellipsify(counterparty, 6)}`
              : `Dev: ${ellipsify(counterparty, 6)}`}{" "}
            ·{" "}
            {t(lang, "Last offer by:", "Última oferta de:")}{" "}
            <strong className="text-foreground">
              {neg.lastOfferBy === "Dev" ? "Dev" : t(lang, "Operator", "Operador")}
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {deal && (
            <Link
              href={`/acuerdo?id=${deal.id}`}
              className="rounded-xl border border-border-low bg-cream/60 px-3 py-1.5 text-xs font-semibold transition hover:bg-cream"
            >
              {t(lang, "View project", "Ver proyecto")}
            </Link>
          )}
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void onClose(neg)}
            className="cursor-pointer rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-1.5 text-xs font-semibold text-destructive transition hover:bg-destructive/20 disabled:opacity-50"
          >
            {isExpired
              ? t(lang, "Close & recover rent", "Cerrar y recuperar renta")
              : t(lang, "Close", "Cerrar")}
          </button>
        </div>
      </div>

      <OfferComparisonTable negotiation={neg} deal={deal} lang={lang} />

      {isExpired ? (
        <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-700 dark:text-rose-300">
          {!deal
            ? t(
                lang,
                "The dev unpublished this project. Close the negotiation to recover the account rent.",
                "El dev despublicó este proyecto. Cerrá la negociación para recuperar la renta."
              )
            : t(
                lang,
                "This project is no longer Open (another offer was signed). Close this negotiation to recover rent.",
                "Este proyecto ya no está Abierto (se firmó otra oferta). Cerrá esta negociación para recuperar la renta."
              )}
        </p>
      ) : isMyTurn ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void onAccept(neg)}
              className="cursor-pointer rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-50"
            >
              {isBusy
                ? t(lang, "Accepting...", "Aceptando...")
                : t(lang, "Accept offer & start deal", "Aceptar oferta e iniciar acuerdo")}
            </button>
            <button
              type="button"
              onClick={() => {
                setCounterForm(termsFormFromNegotiableTerms(neg));
                setCounterOpen((v) => !v);
              }}
              className="cursor-pointer rounded-xl border border-border-low bg-cream/60 px-4 py-2 text-xs font-semibold transition hover:bg-cream"
            >
              {counterOpen
                ? t(lang, "Hide counter-offer", "Ocultar contraoferta")
                : t(lang, "Counter-offer", "Contraofertar")}
            </button>
          </div>

          {counterOpen && (
            <div className="space-y-4 rounded-xl border border-border bg-background/70 p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-muted">
                {t(lang, "Send counter-offer", "Enviar contraoferta")}
              </p>
              <NegotiableTermsFormFields
                value={counterForm}
                onChange={setCounterForm}
                lang={lang}
                compact
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCounterOpen(false)}
                  className="cursor-pointer rounded-xl border border-border-low bg-card px-3.5 py-2 text-xs font-semibold"
                >
                  {t(lang, "Cancel", "Cancelar")}
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={async () => {
                    const ok = await onCounter(neg, counterForm);
                    if (ok) setCounterOpen(false);
                  }}
                  className="cursor-pointer rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                >
                  {isBusy
                    ? t(lang, "Sending...", "Enviando...")
                    : t(lang, "Send counter-offer", "Enviar contraoferta")}
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <p className="text-xs text-muted">
          {t(
            lang,
            "You sent the latest offer. Wait for the counterparty to accept or counter-offer, or close to withdraw.",
            "Vos enviaste la última oferta. Esperá a que la otra parte acepte o contraoferte, o cerrala para retirarte."
          )}
        </p>
      )}
    </article>
  );
}

export default function MisNegociacionesPage() {
  const { deals } = useNovateDealsState();
  const { negotiations, isLoading, error, refresh } =
    useNovateNegotiationsState();
  const identity = useActiveIdentity();
  const client = useNovateClient();
  const { getExplorerUrl } = useCluster();
  const { lang } = useLanguage();

  const [busyId, setBusyId] = useState<string | null>(null);

  const dealById = useMemo(() => {
    const map = new Map<string, Deal>();
    for (const d of deals) map.set(d.id, d);
    return map;
  }, [deals]);

  const asDev = useMemo(() => {
    if (!identity.address) return [];
    return negotiations.filter((n) => n.dev === identity.address);
  }, [negotiations, identity.address]);

  const asOperator = useMemo(() => {
    if (!identity.address) return [];
    return negotiations.filter((n) => n.operator === identity.address);
  }, [negotiations, identity.address]);

  const explorerDesc = (signature: string) =>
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

  const handleAccept = async (neg: Negotiation) => {
    if (!identity.address) return;
    setBusyId(neg.id);
    try {
      const { deal, signature } = await client.acceptNegotiation(
        neg.id,
        identity.address
      );
      toast.success(
        t(
          lang,
          `Offer accepted! "${deal.productName}" is now Active.`,
          `¡Oferta aceptada! "${deal.productName}" ya está Activo.`
        ),
        { description: explorerDesc(signature) }
      );
    } catch (err) {
      toast.error(parseTransactionError(err, lang));
    } finally {
      setBusyId(null);
    }
  };

  const handleCounter = async (
    neg: Negotiation,
    form: TermsFormState
  ): Promise<boolean> => {
    if (!identity.address) return false;
    const parsed = parseTermsFormState(form, lang);
    if (!parsed.terms || parsed.error) {
      toast.error(parsed.error ?? t(lang, "Invalid terms.", "Condiciones inválidas."));
      return false;
    }
    setBusyId(neg.id);
    try {
      const { signature } = await client.counterOffer(
        neg.id,
        parsed.terms,
        identity.address
      );
      toast.success(
        t(lang, "Counter-offer sent.", "Contraoferta enviada."),
        { description: explorerDesc(signature) }
      );
      return true;
    } catch (err) {
      toast.error(parseTransactionError(err, lang));
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const handleClose = async (neg: Negotiation) => {
    if (!identity.address) return;
    setBusyId(neg.id);
    try {
      const { signature } = await client.closeNegotiation(
        neg.id,
        identity.address
      );
      toast.success(
        t(lang, "Negotiation closed.", "Negociación cerrada."),
        { description: explorerDesc(signature) }
      );
    } catch (err) {
      toast.error(parseTransactionError(err, lang));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <NovateShell>
      <div className="space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              {t(lang, "Private Terms Offers", "Ofertas Privadas")}
            </p>
            <h1 className="mt-1 text-2xl font-black tracking-tight md:text-3xl">
              {t(lang, "My Negotiations", "Mis negociaciones")}
            </h1>
            <p className="mt-1 text-sm text-muted">
              {t(
                lang,
                "Only visible to the two parties involved. Compare each offer against the current publication.",
                "Solo visibles para las dos partes. Compará cada oferta contra la publicación vigente."
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void refresh()}
            className="cursor-pointer rounded-xl border border-border-low bg-card px-3.5 py-2 text-xs font-semibold transition hover:bg-cream"
          >
            {t(lang, "Refresh", "Actualizar")}
          </button>
        </div>

        {error != null && (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-xs text-destructive">
            {parseTransactionError(error, lang)}
          </div>
        )}

        {!identity.address ? (
          <div className="space-y-2 rounded-2xl border border-border-low bg-card p-10 text-center">
            <p className="text-sm font-semibold">
              {t(
                lang,
                "Connect your wallet to see your private negotiations.",
                "Conectá tu wallet para ver tus negociaciones privadas."
              )}
            </p>
            <p className="text-xs text-muted">
              {t(
                lang,
                "Connecting your wallet is your login.",
                "Conectar tu wallet es tu inicio de sesión."
              )}
            </p>
          </div>
        ) : isLoading && negotiations.length === 0 ? (
          <div className="rounded-2xl border border-border-low bg-card p-10 text-center text-sm text-muted">
            {t(lang, "Loading negotiations...", "Cargando negociaciones...")}
          </div>
        ) : negotiations.length === 0 ? (
          <div className="space-y-4 rounded-2xl border border-border-low bg-card p-10 text-center">
            <p className="text-base font-bold">
              {t(lang, "You have no negotiations", "No tenés negociaciones")}
            </p>
            <div>
              <Link
                href="/explorar"
                className="inline-block rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground transition hover:bg-primary/90"
              >
                {t(lang, "Explore projects", "Explorar proyectos")}
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            <section className="space-y-4">
              <h2 className="text-sm font-bold uppercase tracking-wide text-muted">
                {t(
                  lang,
                  `As Dev — Offers received (${asDev.length})`,
                  `Como dev — Ofertas recibidas (${asDev.length})`
                )}
              </h2>
              {asDev.length === 0 ? (
                <p className="rounded-xl border border-border-low bg-card p-4 text-xs text-muted">
                  {t(
                    lang,
                    "No offers received on your projects yet.",
                    "Todavía no recibiste ofertas en tus proyectos."
                  )}
                </p>
              ) : (
                <div className="space-y-4">
                  {asDev.map((neg) => (
                    <NegotiationCard
                      key={neg.id}
                      neg={neg}
                      deal={dealById.get(neg.dealId)}
                      role="Dev"
                      lang={lang}
                      busyId={busyId}
                      onAccept={handleAccept}
                      onCounter={handleCounter}
                      onClose={handleClose}
                    />
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-4">
              <h2 className="text-sm font-bold uppercase tracking-wide text-muted">
                {t(
                  lang,
                  `As Operator — Offers sent (${asOperator.length})`,
                  `Como operador — Ofertas enviadas (${asOperator.length})`
                )}
              </h2>
              {asOperator.length === 0 ? (
                <p className="rounded-xl border border-border-low bg-card p-4 text-xs text-muted">
                  {t(
                    lang,
                    "You haven't sent any offers yet.",
                    "Todavía no enviaste ofertas."
                  )}
                </p>
              ) : (
                <div className="space-y-4">
                  {asOperator.map((neg) => (
                    <NegotiationCard
                      key={neg.id}
                      neg={neg}
                      deal={dealById.get(neg.dealId)}
                      role="Operator"
                      lang={lang}
                      busyId={busyId}
                      onAccept={handleAccept}
                      onCounter={handleCounter}
                      onClose={handleClose}
                    />
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </NovateShell>
  );
}
