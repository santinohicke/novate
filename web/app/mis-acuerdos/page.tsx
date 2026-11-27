"use client";

import Link from "next/link";
import { useMemo } from "react";
import {
  CategoryBadge,
  CoverImage,
  StatusBadge,
} from "../components/deal-ui";
import { NovateShell } from "../components/novate-shell";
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
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              {t(lang, "Active & Closed Agreements", "Acuerdos en Marcha y Cerrados")}
            </p>
            <h1 className="mt-1 text-2xl font-black tracking-tight md:text-3xl">
              {t(lang, "My Deals", "Mis acuerdos")}
            </h1>
            <p className="mt-1 text-sm text-muted">
              {t(
                lang,
                "Signed agreements where you are the dev or the licensed operator.",
                "Acuerdos ya firmados donde sos el dev o el operador titular."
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
                "Connect your wallet to see your deals.",
                "Conectá tu wallet para ver tus acuerdos."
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
        ) : isLoading && deals.length === 0 ? (
          <div className="rounded-2xl border border-border-low bg-card p-10 text-center text-sm text-muted">
            {t(lang, "Loading your deals...", "Cargando tus acuerdos...")}
          </div>
        ) : myDeals.length === 0 ? (
          <div className="space-y-4 rounded-2xl border border-border-low bg-card p-10 text-center">
            <p className="text-base font-bold">
              {t(
                lang,
                "You don't have any deals yet",
                "Todavía no tenés acuerdos"
              )}
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link
                href="/explorar"
                className="rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground transition hover:bg-primary/90"
              >
                {t(lang, "Explore projects", "Explorar proyectos")}
              </Link>
              <Link
                href="/publicar"
                className="rounded-xl border border-border-low bg-cream/60 px-4 py-2.5 text-xs font-semibold transition hover:bg-cream"
              >
                {t(lang, "Publish your project", "Publicar tu proyecto")}
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {myDeals.map((deal) => {
              const isDev = deal.dev === identity.address;
              const projected = projectDealState(deal, nowSec);
              const splitOpBps = 10_000 - deal.splitDevBps;

              return (
                <article
                  key={deal.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-border-low bg-card"
                >
                  <CoverImage
                    src={deal.imageUrl}
                    alt={deal.productName}
                    size="card"
                  />

                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                            isDev
                              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                              : "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                          }`}
                        >
                          {isDev
                            ? t(lang, "You are the dev", "Sos el dev")
                            : t(lang, "You are the operator", "Sos el operador")}
                        </span>
                        <StatusBadge status={deal.status} lang={lang} />
                      </div>

                      <div className="flex items-start justify-between gap-2">
                        <h2 className="truncate text-base font-bold tracking-tight">
                          {deal.productName}
                        </h2>
                        <CategoryBadge category={deal.category} lang={lang} />
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-border-low bg-cream/35 p-3 text-xs">
                        <div>
                          <p className="text-muted">
                            {t(lang, "Total revenue", "Facturado")}
                          </p>
                          <p className="font-mono font-bold tabular-nums">
                            {formatUsdc(deal.totalPaid, { lang })} USDC
                          </p>
                        </div>
                        <div>
                          <p className="text-muted">
                            {t(lang, "Streak", "Racha")}
                          </p>
                          <p className="font-semibold tabular-nums">
                            {projected.streak} / {deal.requiredStreak}
                          </p>
                        </div>
                        <div className="col-span-2">
                          <p className="text-muted">
                            {t(lang, "Net split", "Reparto del neto")}
                          </p>
                          <p className="font-semibold">
                            {formatBpsPercent(deal.splitDevBps, lang)} dev /{" "}
                            {formatBpsPercent(splitOpBps, lang)} op.
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex gap-2">
                      <Link
                        href={`/acuerdo?id=${deal.id}`}
                        className="flex-1 rounded-xl border border-border-low bg-cream/60 px-3 py-2 text-center text-xs font-semibold transition hover:bg-cream"
                      >
                        {t(lang, "View dashboard", "Ver panel")}
                      </Link>
                      {deal.status === "Active" && (
                        <Link
                          href={`/checkout?id=${deal.id}`}
                          className="flex-1 rounded-xl bg-primary px-3 py-2 text-center text-xs font-semibold text-primary-foreground transition hover:bg-primary/90"
                        >
                          Checkout
                        </Link>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </NovateShell>
  );
}
