"use client";

import {
  ArrowLeftRight,
  Clock,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useCluster } from "../components/cluster-context";
import {
  NegotiableTermsFormFields,
  parseTermsFormState,
  termsFormFromNegotiableTerms,
  useSigningPhase,
  type TermsFormState,
} from "../components/deal-ui";
import { NovateShell } from "../components/novate-shell";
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
  type SigningPhase,
} from "../components/ui";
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
    <TableContainer>
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>{t(lang, "Term", "Condición")}</TableHead>
            <TableHead>{t(lang, "Latest offer", "Última oferta")}</TableHead>
            <TableHead>
              {deal
                ? `${t(lang, "Published", "Publicación")} (v${deal.termsVersion})`
                : t(lang, "Published", "Publicación")}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow
              key={r.label}
              className={r.differs ? "bg-status-waiting-bg/50" : undefined}
            >
              <TableCell className="font-medium text-muted-foreground">
                {r.label}
              </TableCell>
              <TableCell className="tabular-nums">
                {r.differs ? (
                  <span className="inline-flex flex-wrap items-center gap-1.5 font-semibold text-status-waiting-fg">
                    <ArrowLeftRight
                      size={14}
                      strokeWidth={2}
                      aria-hidden="true"
                      className="shrink-0"
                    />
                    <span>{r.offer}</span>
                    <span className="text-xs font-medium">
                      ({t(lang, "Changed", "Cambia")})
                    </span>
                  </span>
                ) : (
                  <span className="text-foreground">{r.offer}</span>
                )}
              </TableCell>
              <TableCell className="tabular-nums text-muted-foreground">
                {r.published}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

function NegotiationCard({
  neg,
  deal,
  role,
  lang,
  busyId,
  busyAction,
  signingPhase,
  onAccept,
  onCounter,
  onClose,
}: {
  neg: Negotiation;
  deal: Deal | undefined;
  role: "Dev" | "Operator";
  lang: "en" | "es";
  busyId: string | null;
  busyAction: "accept" | "counter" | "close" | null;
  signingPhase: SigningPhase;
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
  const isCardBusy = busyId === neg.id;
  const anyBusy = busyId !== null;

  const waitingSentence =
    role === "Dev"
      ? t(lang, "Waiting for the operator", "Esperando al operador")
      : t(lang, "Waiting for the dev", "Esperando al dev");

  return (
    <Card
      className={
        isMyTurn ? "border-border-strong" : undefined
      }
    >
      <CardHeader className="space-y-3">
        {/* Estado del turno arriba en una frase */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {isExpired ? (
            <StatusChip
              tone="reverted"
              label={t(lang, "Expired", "Vencida")}
            />
          ) : isMyTurn ? (
            <StatusChip
              tone="waiting"
              label={t(lang, "Your turn to respond", "Te toca responder")}
            />
          ) : (
            <Chip size="sm">
              <Clock size={13} strokeWidth={2} aria-hidden="true" />
              <span>{waitingSentence}</span>
            </Chip>
          )}

          <div className="flex flex-wrap gap-2">
            {deal && (
              <Link
                href={`/acuerdo?id=${deal.id}`}
                className={buttonVariants({ variant: "secondary", size: "sm" })}
              >
                {t(lang, "View project", "Ver proyecto")}
              </Link>
            )}
            <Button
              type="button"
              variant="outline-destructive"
              size="sm"
              loading={isCardBusy && busyAction === "close"}
              loadingText={
                signingPhaseLabel(signingPhase, lang) ||
                t(lang, "Closing…", "Cerrando…")
              }
              disabled={anyBusy}
              onClick={() => void onClose(neg)}
            >
              {isExpired
                ? t(lang, "Close & recover rent", "Cerrar y recuperar renta")
                : t(lang, "Close", "Cerrar")}
            </Button>
          </div>
        </div>

        <div className="space-y-1">
          <CardTitle className="text-xl">
            {deal
              ? deal.productName
              : `${t(lang, "Unpublished project", "Proyecto despublicado")} #${neg.dealNumericId.toString()}`}
          </CardTitle>

          <p className="text-xs text-muted-foreground">
            {role === "Dev"
              ? t(lang, "Operator:", "Operador:")
              : "Dev:"}{" "}
            <span className="font-mono tabular-nums text-foreground">
              {ellipsify(counterparty, 6)}
            </span>{" "}
            <span aria-hidden="true">·</span>{" "}
            {t(lang, "Last offer by:", "Última oferta de:")}{" "}
            <strong className="font-semibold text-foreground">
              {neg.lastOfferBy === "Dev"
                ? "Dev"
                : t(lang, "Operator", "Operador")}
            </strong>
          </p>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <OfferComparisonTable negotiation={neg} deal={deal} lang={lang} />

        {isCardBusy && <SigningStatusBanner phase={signingPhase} lang={lang} />}

        {isExpired ? (
          <InsetSurface className="border-status-danger-border bg-status-danger-bg text-xs font-medium text-status-danger-fg">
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
          </InsetSurface>
        ) : isMyTurn ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="primary"
                size="md"
                loading={isCardBusy && busyAction === "accept"}
                loadingText={
                  signingPhaseLabel(signingPhase, lang) ||
                  t(lang, "Accepting…", "Aceptando…")
                }
                disabled={anyBusy}
                onClick={() => void onAccept(neg)}
              >
                {t(
                  lang,
                  "Accept offer & start deal",
                  "Aceptar oferta e iniciar acuerdo"
                )}
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="md"
                disabled={anyBusy}
                onClick={() => {
                  setCounterForm(termsFormFromNegotiableTerms(neg));
                  setCounterOpen((v) => !v);
                }}
              >
                {counterOpen
                  ? t(lang, "Hide counter-offer", "Ocultar contraoferta")
                  : t(lang, "Counter-offer", "Contraofertar")}
              </Button>
            </div>

            {counterOpen && (
              <InsetSurface className="space-y-4 p-4 sm:p-5">
                <p className="font-display text-base font-semibold text-foreground">
                  {t(lang, "Send counter-offer", "Enviar contraoferta")}
                </p>
                <NegotiableTermsFormFields
                  value={counterForm}
                  onChange={setCounterForm}
                  lang={lang}
                  compact
                />
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={anyBusy}
                    onClick={() => setCounterOpen(false)}
                  >
                    {t(lang, "Cancel", "Cancelar")}
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    loading={isCardBusy && busyAction === "counter"}
                    loadingText={
                      signingPhaseLabel(signingPhase, lang) ||
                      t(lang, "Sending…", "Enviando…")
                    }
                    disabled={anyBusy}
                    onClick={async () => {
                      const ok = await onCounter(neg, counterForm);
                      if (ok) setCounterOpen(false);
                    }}
                  >
                    {t(lang, "Send counter-offer", "Enviar contraoferta")}
                  </Button>
                </div>
              </InsetSurface>
            )}
          </div>
        ) : (
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t(
              lang,
              "You sent the latest offer. Wait for the counterparty to accept or counter-offer, or close to withdraw.",
              "Vos enviaste la última oferta. Esperá a que la otra parte acepte o contraoferte, o cerrala para retirarte."
            )}
          </p>
        )}
      </CardContent>
    </Card>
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
  const signing = useSigningPhase();

  const [busyId, setBusyId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<
    "accept" | "counter" | "close" | null
  >(null);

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
    setBusyAction("accept");
    try {
      const { deal, signature } = await signing.run(() =>
        client.acceptNegotiation(neg.id, identity.address!)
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
      setBusyAction(null);
    }
  };

  const handleCounter = async (
    neg: Negotiation,
    form: TermsFormState
  ): Promise<boolean> => {
    if (!identity.address) return false;
    const parsed = parseTermsFormState(form, lang);
    if (!parsed.terms || parsed.error) {
      toast.error(
        parsed.error ?? t(lang, "Invalid terms.", "Condiciones inválidas.")
      );
      return false;
    }
    setBusyId(neg.id);
    setBusyAction("counter");
    try {
      const { signature } = await signing.run(() =>
        client.counterOffer(neg.id, parsed.terms!, identity.address!)
      );
      toast.success(t(lang, "Counter-offer sent.", "Contraoferta enviada."), {
        description: explorerDesc(signature),
      });
      return true;
    } catch (err) {
      toast.error(parseTransactionError(err, lang));
      return false;
    } finally {
      setBusyId(null);
      setBusyAction(null);
    }
  };

  const handleClose = async (neg: Negotiation) => {
    if (!identity.address) return;
    setBusyId(neg.id);
    setBusyAction("close");
    try {
      const { signature } = await signing.run(() =>
        client.closeNegotiation(neg.id, identity.address!)
      );
      toast.success(t(lang, "Negotiation closed.", "Negociación cerrada."), {
        description: explorerDesc(signature),
      });
    } catch (err) {
      toast.error(parseTransactionError(err, lang));
    } finally {
      setBusyId(null);
      setBusyAction(null);
    }
  };

  return (
    <NovateShell>
      <div className="space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {t(lang, "My Negotiations", "Mis negociaciones")}
            </h1>
            <p className="text-sm text-muted-foreground sm:text-base">
              {t(
                lang,
                "Only visible to the two parties involved. Compare each offer against the current publication.",
                "Solo visibles para las dos partes. Compará cada oferta contra la publicación vigente."
              )}
            </p>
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

        {error != null && (
          <InsetSurface
            role="alert"
            className="border-status-danger-border bg-status-danger-bg text-sm font-medium text-status-danger-fg"
          >
            {parseTransactionError(error, lang)}
          </InsetSurface>
        )}

        {!identity.address ? (
          <Card className="p-10 text-center">
            <div className="mx-auto max-w-md space-y-2">
              <p className="font-display text-lg font-semibold text-foreground">
                {t(
                  lang,
                  "Connect your wallet to see your private negotiations.",
                  "Conectá tu wallet para ver tus negociaciones privadas."
                )}
              </p>
              <p className="text-sm text-muted-foreground">
                {t(
                  lang,
                  "Connecting your wallet is your login.",
                  "Conectar tu wallet es tu inicio de sesión."
                )}
              </p>
            </div>
          </Card>
        ) : isLoading && negotiations.length === 0 ? (
          <div className="space-y-4">
            <Skeleton className="h-64 w-full rounded-2xl" />
            <Skeleton className="h-64 w-full rounded-2xl" />
          </div>
        ) : negotiations.length === 0 ? (
          <Card className="p-10 text-center">
            <div className="mx-auto max-w-md space-y-4">
              <p className="font-display text-lg font-semibold text-foreground">
                {t(lang, "You have no negotiations", "No tenés negociaciones")}
              </p>
              <div>
                <Link
                  href="/explorar"
                  className={buttonVariants({ variant: "primary", size: "md" })}
                >
                  {t(lang, "Explore projects", "Explorar proyectos")}
                </Link>
              </div>
            </div>
          </Card>
        ) : (
          <div className="space-y-8">
            <section className="space-y-4">
              <h2 className="font-display text-lg font-semibold text-foreground">
                {t(
                  lang,
                  `As Dev — Offers received (${asDev.length})`,
                  `Como dev — Ofertas recibidas (${asDev.length})`
                )}
              </h2>
              {asDev.length === 0 ? (
                <InsetSurface className="text-sm text-muted-foreground">
                  {t(
                    lang,
                    "No offers received on your projects yet.",
                    "Todavía no recibiste ofertas en tus proyectos."
                  )}
                </InsetSurface>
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
                      busyAction={busyAction}
                      signingPhase={signing.phase}
                      onAccept={handleAccept}
                      onCounter={handleCounter}
                      onClose={handleClose}
                    />
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-4">
              <h2 className="font-display text-lg font-semibold text-foreground">
                {t(
                  lang,
                  `As Operator — Offers sent (${asOperator.length})`,
                  `Como operador — Ofertas enviadas (${asOperator.length})`
                )}
              </h2>
              {asOperator.length === 0 ? (
                <InsetSurface className="text-sm text-muted-foreground">
                  {t(
                    lang,
                    "You haven't sent any offers yet.",
                    "Todavía no enviaste ofertas."
                  )}
                </InsetSurface>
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
                      busyAction={busyAction}
                      signingPhase={signing.phase}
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
