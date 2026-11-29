"use client";

import { ArrowRight, Layers } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { t } from "../../lib/i18n";
import {
  categoryLabel,
  formatBpsPercent,
  formatDuration,
  formatUsdc,
  formulaLabel,
  type AppLang,
  type Deal,
} from "../../lib/novate";
import { safeImageUrl } from "../../lib/safe-url";
import { StatusBadge } from "../deal-ui";
import { Chip } from "../ui";

/**
 * Tarjeta de proyecto reutilizable para Portada y Explorar.
 * Reserva relación 16:9 (CLS < 0,1) y usa un único enlace accesible.
 */
export function ProjectCard({ deal, lang }: { deal: Deal; lang: AppLang }) {
  const trimmedSrc = safeImageUrl(deal.imageUrl);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  const hasSrc = trimmedSrc.length > 0;
  const hasFailed = hasSrc && failedSrc === trimmedSrc;
  const isLoaded = hasSrc && loadedSrc === trimmedSrc;

  useEffect(() => {
    if (!hasSrc || hasFailed || isLoaded) return;
    const el = imgRef.current;
    if (!el || !el.complete || el.naturalWidth <= 0) return;
    const rafId = requestAnimationFrame(() => {
      setLoadedSrc(trimmedSrc);
    });
    return () => cancelAnimationFrame(rafId);
  }, [hasSrc, hasFailed, isLoaded, trimmedSrc]);

  const splitOpBps = 10_000 - deal.splitDevBps;

  return (
    <Link
      href={`/acuerdo?id=${deal.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground transition-[transform,box-shadow,border-color] duration-[180ms] ease-out hover:-translate-y-0.5 hover:border-border-strong hover:shadow-[var(--shadow-card-hover)] motion-reduce:transition-none motion-reduce:hover:translate-y-0"
    >
      <div className="relative aspect-video w-full overflow-hidden border-b border-border bg-surface">
        {(!hasSrc || hasFailed) && (
          <div
            aria-hidden="true"
            className="flex h-full w-full items-center justify-center bg-gradient-to-br from-surface via-card to-surface text-muted-foreground/50"
          >
            <Layers size={28} strokeWidth={1.5} />
          </div>
        )}
        {hasSrc && !hasFailed && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            ref={imgRef}
            src={trimmedSrc}
            alt={deal.productName}
            loading="lazy"
            onLoad={() => setLoadedSrc(trimmedSrc)}
            onError={() => setFailedSrc(trimmedSrc)}
            className={`h-full w-full object-cover transition-opacity duration-300 motion-reduce:transition-none ${
              isLoaded ? "opacity-100" : "opacity-0"
            }`}
          />
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between gap-4 p-5">
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2.5">
            <h3 className="min-w-0 flex-1 truncate font-display text-lg font-semibold tracking-tight text-foreground group-hover:underline">
              {deal.productName}
            </h3>
            <div className="flex shrink-0 items-center gap-1.5">
              {deal.status !== "Open" && (
                <StatusBadge status={deal.status} lang={lang} />
              )}
              <Chip size="sm">{categoryLabel(deal.category, lang)}</Chip>
            </div>
          </div>

          <p className="line-clamp-2 min-h-[2.75rem] text-sm leading-relaxed text-muted-foreground">
            {deal.description ||
              t(lang, "No description provided.", "Sin descripción.")}
          </p>
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-xs">
            <div className="flex items-baseline gap-1.5">
              <span className="text-muted-foreground">
                {t(lang, "Operator receives", "Operador recibe")}
              </span>
              <span className="font-display text-sm font-semibold tabular-nums text-accent-ink">
                {formatBpsPercent(splitOpBps, lang)}
              </span>
            </div>
            <span className="truncate font-medium text-foreground">
              {formulaLabel(deal.priceFormula, lang)}
            </span>
          </div>

          <div className="flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
            <span className="tabular-nums">
              {t(lang, "Goal", "Meta")}{" "}
              {formatUsdc(deal.threshold, { minDecimals: 0, lang })} USDC /{" "}
              {formatDuration(deal.periodSecs, lang)}
            </span>
            <span className="inline-flex items-center gap-1 font-semibold text-foreground transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0">
              <span>{t(lang, "View", "Ver")}</span>
              <ArrowRight size={14} strokeWidth={2} aria-hidden="true" />
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
