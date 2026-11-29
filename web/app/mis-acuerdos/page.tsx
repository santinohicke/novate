"use client";

import { Briefcase, RefreshCw, UserCheck } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { CategoryBadge, CoverImage, StatusBadge } from "../components/deal-ui";
import { NovateShell } from "../components/novate-shell";
import {
  Button,
  Card,
  Chip,
  DealCardSkeleton,
  InsetSurface,
  buttonVariants,
} from "../components/ui";
import { parseTransactionError } from "../lib/errors";
import { t, useLanguage } from "../lib/i18n";
import {
  formatBpsPercent,
  formatUsdc,
  projectDealState,
  useActiveIdentity,
  useNovateDealsState,
  useNowSeconds,
} from "../lib/novate";

export default function MisAcuerdosPage() {
  const { deals, isLoading, error, refresh } = useNovateDealsState();
  const identity = useActiveIdentity();
  const nowSec = useNowSeconds();
  const { lang } = useLanguage();

  const myDeals = useMemo(() => {
    if (!identity.address) return [];
    return deals.filter(
      (d) =>
        d.status !== "Open" &&
        (d.dev === identity.address || d.operator === identity.address)
    );
  }, [deals, identity.address]);

  return (
    <NovateShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {t(lang, "My Deals", "Mis acuerdos")}
            </h1>
            <p className="text-sm text-muted-foreground sm:text-base">
              {t(
                lang,
                "Signed agreements where you are the dev or the licensed operator.",
                "Acuerdos ya firmados donde sos el dev o el operador titular."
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
                  "Connect your wallet to see your deals.",
                  "Conectá tu wallet para ver tus acuerdos."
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
        ) : isLoading && deals.length === 0 ? (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            <DealCardSkeleton />
            <DealCardSkeleton />
            <DealCardSkeleton />
          </div>
        ) : myDeals.length === 0 ? (
          <Card className="p-10 text-center">
            <div className="mx-auto max-w-md space-y-4">
              <p className="font-display text-lg font-semibold text-foreground">
                {t(
                  lang,
                  "You don't have any deals yet",
                  "Todavía no tenés acuerdos"
                )}
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                <Link
                  href="/explorar"
                  className={buttonVariants({ variant: "primary", size: "md" })}
                >
                  {t(lang, "Explore projects", "Explorar proyectos")}
                </Link>
                <Link
                  href="/publicar"
                  className={buttonVariants({
                    variant: "secondary",
                    size: "md",
                  })}
                >
                  {t(lang, "Publish your project", "Publicar tu proyecto")}
                </Link>
              </div>
            </div>
          </Card>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {myDeals.map((deal) => {
              const isDev = deal.dev === identity.address;
              const projected = projectDealState(deal, nowSec);
              const splitOpBps = 10_000 - deal.splitDevBps;

              return (
                <Card key={deal.id} className="flex flex-col overflow-hidden">
                  <CoverImage
                    src={deal.imageUrl}
                    alt={deal.productName}
                    size="card"
                    seed={deal.id}
                    category={deal.category}
                    lang={lang}
                  />

                  <div className="flex flex-1 flex-col justify-between gap-4 p-5">
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Chip active={isDev} size="sm">
                          {isDev ? (
                            <UserCheck
                              size={13}
                              strokeWidth={2}
                              aria-hidden="true"
                            />
                          ) : (
                            <Briefcase
                              size={13}
                              strokeWidth={2}
                              aria-hidden="true"
                            />
                          )}
                          <span>
                            {isDev
                              ? t(lang, "You are the dev", "Sos el dev")
                              : t(
                                  lang,
                                  "You are the operator",
                                  "Sos el operador"
                                )}
                          </span>
                        </Chip>
                        <StatusBadge status={deal.status} lang={lang} />
                      </div>

                      <div className="flex items-start justify-between gap-2">
                        <h2 className="font-display min-w-0 truncate text-lg font-semibold tracking-tight text-foreground">
                          {deal.productName}
                        </h2>
                        <CategoryBadge category={deal.category} lang={lang} />
                      </div>

                      <InsetSurface className="grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <p className="text-muted-foreground">
                            {t(lang, "Total revenue", "Facturado")}
                          </p>
                          <p className="mt-0.5 font-semibold tabular-nums text-foreground">
                            {formatUsdc(deal.totalPaid, { lang })} USDC
                          </p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">
                            {t(lang, "Streak", "Racha")}
                          </p>
                          <p className="mt-0.5 font-semibold tabular-nums text-foreground">
                            {projected.streak} / {deal.requiredStreak}
                          </p>
                        </div>
                        <div className="col-span-2">
                          <p className="text-muted-foreground">
                            {t(lang, "Net split", "Reparto del neto")}
                          </p>
                          <p className="mt-0.5 font-semibold tabular-nums text-foreground">
                            {formatBpsPercent(deal.splitDevBps, lang)} dev /{" "}
                            {formatBpsPercent(splitOpBps, lang)} op.
                          </p>
                        </div>
                      </InsetSurface>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Link
                        href={`/acuerdo?id=${deal.id}`}
                        className={`${buttonVariants({
                          variant: "secondary",
                          size: "sm",
                        })} flex-1`}
                      >
                        {t(lang, "View dashboard", "Ver panel")}
                      </Link>
                      {deal.status === "Active" && (
                        <Link
                          href={`/checkout?id=${deal.id}`}
                          className={`${buttonVariants({
                            variant: "primary",
                            size: "sm",
                          })} flex-1`}
                        >
                          Checkout
                        </Link>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </NovateShell>
  );
}
