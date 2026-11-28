"use client";

import {
  ArrowRight,
  ExternalLink,
  Pause,
  Play,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { parseTransactionError } from "../../lib/errors";
import { t, useLanguage } from "../../lib/i18n";
import {
  formatUsdc,
  NOVATE_PROGRAM_ID,
  useNovateDealsState,
} from "../../lib/novate";
import { useCluster } from "../cluster-context";
import { NovateShell } from "../novate-shell";
import {
  Button,
  buttonVariants,
  Card,
  CardContent,
  DealCardSkeleton,
  Skeleton,
} from "../ui";
import { ProjectCard } from "./project-card";

export function LandingView() {
  const { deals, isLoading, error, refresh } = useNovateDealsState();
  const { cluster, getExplorerUrl } = useCluster();
  const { lang } = useLanguage();
  const [tickerPaused, setTickerPaused] = useState(false);

  const openDeals = useMemo(
    () =>
      deals
        .filter((d) => d.status === "Open")
        .sort((a, b) => b.createdAt - a.createdAt),
    [deals]
  );

  const recentOpenDeals = useMemo(() => openDeals.slice(0, 6), [openDeals]);

  const totalPaidUsdc = useMemo(
    () => deals.reduce((sum, deal) => sum + deal.totalPaid, 0n),
    [deals]
  );

  const steps = [
    {
      num: "01",
      title: t(lang, "Publish", "Publicá"),
      body: t(
        lang,
        "Set split, period goal, and buyout formula.",
        "Definí reparto, meta por período y compra."
      ),
    },
    {
      num: "02",
      title: t(lang, "Negotiate", "Negociá"),
      body: t(
        lang,
        "Operators sign as-is or send private counter-offers.",
        "Un operador firma tal cual o negocia en privado."
      ),
    },
    {
      num: "03",
      title: t(lang, "Get paid automatically", "Cobrá automático"),
      body: t(
        lang,
        "Every USDC payment splits on-chain in one transaction.",
        "Cada cobro en USDC se reparte solo en la misma transacción."
      ),
    },
  ];

  const tickerItems = [
    t(lang, "No intermediaries", "Sin intermediarios"),
    t(lang, "Automatic split", "Reparto automático"),
    t(lang, "Forced buyout", "Compra forzosa"),
    t(lang, "Zero trust cost", "Costo cero de confianza"),
  ];

  const trustReasons = [
    {
      title: t(
        lang,
        "USDC in seconds for fractions of a cent",
        "USDC en segundos con comisiones de centavos"
      ),
      body: t(
        lang,
        "Every checkout settles immediately on Solana so small recurring payments stay viable.",
        "Cada venta se liquida al instante en Solana para que cualquier cobro rinda sin comisiones altas."
      ),
    },
    {
      title: t(
        lang,
        "Rules nobody can change",
        "Reglas que nadie puede cambiar"
      ),
      body: t(
        lang,
        "Once signed, the split, period goal, inactivity window, and buyout formula are locked on-chain.",
        "Una vez firmado el acuerdo, el reparto, la meta, el plazo y la fórmula de compra quedan fijos on-chain."
      ),
    },
    {
      title: t(
        lang,
        "The program never holds funds",
        "El program nunca retiene fondos"
      ),
      body: t(
        lang,
        "Every payment transfers straight to dev, operator, and treasury accounts with no vault.",
        "Cada cobro transfiere directo a las cuentas del dev, del operador y de Novate, sin bóveda intermedia."
      ),
    },
  ];

  return (
    <NovateShell mainClassName="py-0">
      <div className="landing-top space-y-20 pb-16 pt-8 sm:space-y-24 sm:pt-12 md:space-y-28 md:pb-24 md:pt-16">
        {/* 1. Hero */}
        <section className="relative">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-40 inset-x-0 xl:-inset-x-16 h-[620px] bg-hero-glow"
          />
          <div className="hero-stack relative space-y-7">
            <h1 className="text-hero max-w-4xl font-bold text-foreground">
              {lang === "en" ? (
                <>
                  Fork a dead side project.
                  <br />
                  Make it earn.
                </>
              ) : (
                <>
                  Tomá un side project parado.
                  <br />
                  Hacelo facturar.
                </>
              )}
            </h1>

            <p className="max-w-2xl text-lg leading-relaxed text-muted-foreground sm:text-xl">
              {t(
                lang,
                "On-chain revenue-share agreements with a buyout option in USDC on Solana.",
                "Acuerdos de revenue-share con opción de compra en USDC que se ejecutan solos en Solana."
              )}
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/explorar"
                className={buttonVariants({ variant: "primary", size: "lg" })}
              >
                {t(lang, "Explore projects", "Explorar proyectos")}
              </Link>
              <Link
                href="/publicar"
                className={buttonVariants({ variant: "secondary", size: "lg" })}
              >
                <span>
                  {t(lang, "Publish your project", "Publicar tu proyecto")}
                </span>
                <ArrowRight size={17} strokeWidth={2} aria-hidden="true" />
              </Link>
            </div>

            <div className="flex min-h-6 items-center gap-2 pt-1 text-sm text-muted-foreground tabular-nums">
              {isLoading && deals.length === 0 ? (
                <Skeleton className="h-4 w-72 max-w-full" />
              ) : error != null && deals.length === 0 ? (
                <span>
                  {t(
                    lang,
                    `Live on Solana ${cluster} · Could not read live counts right now.`,
                    `En vivo en Solana ${cluster} · No se pudieron leer las cifras ahora.`
                  )}
                </span>
              ) : (
                <>
                  <span
                    aria-hidden="true"
                    className="size-2 shrink-0 rounded-full bg-accent-ink"
                  />
                  <span>
                    {openDeals.length}{" "}
                    {t(
                      lang,
                      openDeals.length === 1
                        ? "open project"
                        : "open projects",
                      openDeals.length === 1
                        ? "proyecto abierto"
                        : "proyectos abiertos"
                    )}{" "}
                    ·{" "}
                    {formatUsdc(totalPaidUsdc, {
                      minDecimals: 0,
                      maxDecimals: 2,
                      lang,
                    })}{" "}
                    {t(
                      lang,
                      `USDC settled by Novate on ${cluster}`,
                      `USDC cobrados por Novate en ${cluster}`
                    )}
                  </span>
                </>
              )}
            </div>
          </div>
        </section>

        {/* 2. Cómo funciona en 3 pasos (una fila con conectores) */}
        <section
          aria-labelledby="home-steps-heading"
          className="space-y-6 border-t border-border pt-12"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2
              id="home-steps-heading"
              className="font-display text-2xl font-semibold tracking-tight sm:text-3xl"
            >
              {t(lang, "How it works in 3 steps", "Cómo funciona en 3 pasos")}
            </h2>
            <Link
              href="/como-funciona"
              className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-accent-ink underline hover:opacity-80"
            >
              <span>{t(lang, "Read full rules", "Ver reglas completas")}</span>
              <ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
            </Link>
          </div>

          <ol className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-6 md:flex-row md:items-start md:justify-between md:gap-4 md:p-8">
            {steps.map((step, idx) => (
              <li
                key={step.num}
                className="flex flex-1 flex-col gap-3 md:flex-row md:items-start"
              >
                <div className="flex-1 space-y-1.5">
                  <div className="flex items-baseline gap-2.5">
                    <span className="font-display text-sm font-semibold tabular-nums text-accent-ink">
                      {step.num}
                    </span>
                    <h3 className="font-display text-lg font-semibold text-foreground">
                      {step.title}
                    </h3>
                  </div>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {step.body}
                  </p>
                </div>

                {idx < steps.length - 1 && (
                  <div
                    aria-hidden="true"
                    className="hidden items-center px-2 pt-1 text-muted-foreground/60 md:flex"
                  >
                    <ArrowRight size={18} strokeWidth={1.75} />
                  </div>
                )}
              </li>
            ))}
          </ol>
        </section>

        {/* 3. Banda en movimiento (solo CSS, se detiene con foco/hover/botón y prefers-reduced-motion) */}
        <section
          aria-label={t(lang, "Key guarantees", "Garantías clave")}
          className="marquee-group relative overflow-hidden rounded-2xl border border-border bg-surface py-4"
        >
          <div className="flex items-center gap-3 px-4">
            <div className="min-w-0 flex-1 overflow-hidden">
              <div
                className={`flex w-max items-center gap-6 whitespace-nowrap motion-reduce:w-full motion-reduce:flex-wrap motion-reduce:gap-x-6 motion-reduce:gap-y-2 motion-reduce:whitespace-normal ${
                  tickerPaused ? "" : "animate-marquee"
                }`}
                style={
                  tickerPaused ? { animationPlayState: "paused" } : undefined
                }
              >
                <div className="flex items-center gap-6">
                  {tickerItems.map((item) => (
                    <span
                      key={item}
                      className="inline-flex items-center gap-6 font-display text-base font-semibold tracking-tight text-foreground sm:text-lg"
                    >
                      <span>{item}</span>
                      <span
                        aria-hidden="true"
                        className="size-1.5 rounded-full bg-accent-ink"
                      />
                    </span>
                  ))}
                </div>
                <div
                  aria-hidden="true"
                  className="flex items-center gap-6 motion-reduce:hidden"
                >
                  {tickerItems.map((item) => (
                    <span
                      key={`dup-${item}`}
                      className="inline-flex items-center gap-6 font-display text-base font-semibold tracking-tight text-foreground sm:text-lg"
                    >
                      <span>{item}</span>
                      <span className="size-1.5 rounded-full bg-accent-ink" />
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setTickerPaused((prev) => !prev)}
              aria-pressed={tickerPaused}
              aria-label={
                tickerPaused
                  ? t(lang, "Resume moving band", "Reanudar banda")
                  : t(lang, "Pause moving band", "Pausar banda")
              }
              className="relative inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:bg-card/80 after:absolute after:-inset-1 after:content-[''] motion-reduce:hidden"
            >
              {tickerPaused ? (
                <Play size={14} strokeWidth={2} aria-hidden="true" />
              ) : (
                <Pause size={14} strokeWidth={2} aria-hidden="true" />
              )}
            </button>
          </div>
        </section>

        {/* 4. Proyectos abiertos (6 más recientes o estado vacío con acción) */}
        <section
          aria-labelledby="home-open-deals-heading"
          className="space-y-6"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2
              id="home-open-deals-heading"
              className="font-display text-2xl font-semibold tracking-tight sm:text-3xl"
            >
              {t(lang, "Open projects", "Proyectos abiertos")}
            </h2>
            <Link
              href="/explorar"
              className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-accent-ink underline hover:opacity-80"
            >
              <span>{t(lang, "View all", "Ver todos")}</span>
              <ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
            </Link>
          </div>

          {error != null && deals.length === 0 ? (
            <Card>
              <CardContent className="flex flex-wrap items-center justify-between gap-4 pt-6">
                <p className="text-sm text-status-danger-fg">
                  {t(
                    lang,
                    "Could not load open projects from Solana:",
                    "No se pudieron cargar los proyectos abiertos desde Solana:"
                  )}{" "}
                  {parseTransactionError(error, lang)}
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void refresh()}
                >
                  <RefreshCw size={14} strokeWidth={2} aria-hidden="true" />
                  <span>{t(lang, "Retry", "Reintentar")}</span>
                </Button>
              </CardContent>
            </Card>
          ) : isLoading && deals.length === 0 ? (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <DealCardSkeleton key={idx} />
              ))}
            </div>
          ) : recentOpenDeals.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-start gap-4 pt-6 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <p className="font-display text-lg font-semibold text-foreground">
                    {t(
                      lang,
                      "No open projects yet.",
                      "Todavía no hay proyectos abiertos."
                    )}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {t(
                      lang,
                      "Publish the first side project with your split, goal, and buyout terms.",
                      "Publicá el primero con tu reparto, meta y condiciones de compra."
                    )}
                  </p>
                </div>
                <Link
                  href="/publicar"
                  className={buttonVariants({ variant: "primary", size: "md" })}
                >
                  {t(lang, "Publish the first one", "Publicar el primero")}
                </Link>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {recentOpenDeals.map((deal) => (
                <ProjectCard key={deal.id} deal={deal} lang={lang} />
              ))}
            </div>
          )}
        </section>

        {/* 5. Por qué Solana / por qué confiar (dos columnas de texto) */}
        <section
          aria-labelledby="home-trust-heading"
          className="grid gap-8 border-t border-border pt-12 md:grid-cols-12 md:gap-10"
        >
          <div className="space-y-4 md:col-span-5">
            <h2
              id="home-trust-heading"
              className="font-display text-2xl font-semibold tracking-tight sm:text-3xl"
            >
              {t(
                lang,
                "Why trust the agreement",
                "Por qué confiar en el acuerdo"
              )}
            </h2>
            <p className="text-base leading-relaxed text-muted-foreground">
              {t(
                lang,
                "Neither side has to take the other's word for revenue splits, milestones, or buyout rights.",
                "Ninguna parte tiene que confiar de palabra en los cobros, las metas o la compra."
              )}
            </p>
            <div>
              <a
                href={getExplorerUrl(`/address/${NOVATE_PROGRAM_ID}`)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-accent-ink underline hover:opacity-80"
              >
                <span>{t(lang, "Verify on Solana", "Verificar en Solana")}</span>
                <ExternalLink size={14} strokeWidth={2} aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="divide-y divide-border border-y border-border md:col-span-7">
            {trustReasons.map((reason) => (
              <div key={reason.title} className="space-y-1.5 py-5 first:pt-0 md:first:pt-0">
                <h3 className="font-display text-lg font-semibold text-foreground">
                  {reason.title}
                </h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {reason.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* 6. Cierre */}
        <section aria-labelledby="home-closing-heading">
          <Card className="p-6 sm:p-10">
            <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
              <div className="max-w-xl space-y-2">
                <h2
                  id="home-closing-heading"
                  className="font-display text-2xl font-semibold tracking-tight sm:text-3xl"
                >
                  {t(
                    lang,
                    "Publish your side project",
                    "Publicá tu side project"
                  )}
                </h2>
                <p className="text-base leading-relaxed text-muted-foreground">
                  {t(
                    lang,
                    "Set your terms in minutes or explore projects ready to grow on Solana devnet.",
                    "Definí tus condiciones en minutos o explorá proyectos listos para crecer en Solana devnet."
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/publicar"
                  className={buttonVariants({ variant: "primary", size: "lg" })}
                >
                  <span>
                    {t(lang, "Publish your project", "Publicar tu proyecto")}
                  </span>
                  <ArrowRight size={17} strokeWidth={2} aria-hidden="true" />
                </Link>
                <Link
                  href="/explorar"
                  className={buttonVariants({
                    variant: "secondary",
                    size: "lg",
                  })}
                >
                  {t(lang, "Explore projects", "Explorar proyectos")}
                </Link>
              </div>
            </div>
          </Card>
        </section>
      </div>
    </NovateShell>
  );
}
