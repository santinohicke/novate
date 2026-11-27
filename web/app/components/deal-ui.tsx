"use client";

import Link from "next/link";
import { useState, type ChangeEvent } from "react";
import { t } from "../lib/i18n";
import {
  categoryLabel,
  formatBpsPercent,
  formatDuration,
  formatUsdc,
  formulaLabel,
  parseUsdcToUnits,
  statusLabel,
  utf8ByteLength,
  validateNegotiableTerms,
  type AppLang,
  type Deal,
  type DealCategory,
  type DealStatus,
  type NegotiableTerms,
  type PaymentSplit,
  type PriceFormula,
} from "../lib/novate";
import { uploadImage, type UploadWallet } from "../lib/upload";

export function CoverImage({
  src,
  alt,
  size = "card",
}: {
  src: string;
  alt: string;
  size?: "card" | "detail";
}) {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const trimmed = src.trim();
  const isLoaded = trimmed.length > 0 && loadedSrc === trimmed;
  const hasFailed = failedSrc === trimmed;
  const heightClass = size === "detail" ? "h-56 md:h-72" : "h-40";

  return (
    <div
      className={`relative w-full overflow-hidden bg-zinc-200 dark:bg-zinc-800 ${heightClass}`}
    >
      {trimmed.length > 0 && !hasFailed && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={trimmed}
          alt={alt}
          loading="lazy"
          onLoad={() => setLoadedSrc(trimmed)}
          onError={() => setFailedSrc(trimmed)}
          className={`h-full w-full object-cover transition-opacity duration-300 ${
            isLoaded ? "opacity-100" : "opacity-0"
          }`}
        />
      )}
    </div>
  );
}

export function CategoryBadge({
  category,
  lang,
}: {
  category: DealCategory;
  lang: AppLang;
}) {
  return (
    <span className="inline-flex items-center rounded-md border border-border-low bg-cream/70 px-2 py-0.5 text-[11px] font-medium text-foreground">
      {categoryLabel(category, lang)}
    </span>
  );
}

export function StatusBadge({
  status,
  lang = "en",
}: {
  status: DealStatus;
  lang?: AppLang;
}) {
  const styles: Record<DealStatus, string> = {
    Open: "border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-300",
    Active:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300",
    Bought:
      "border-purple-500/30 bg-purple-500/10 text-purple-600 dark:text-purple-300",
    Reverted:
      "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles[status]}`}
    >
      {statusLabel(status, lang)}
    </span>
  );
}

export function FormulaBreakdown({
  formula,
  lang = "en",
}: {
  formula: PriceFormula;
  lang?: AppLang;
}) {
  if (formula.kind === "fixed") {
    return (
      <p className="text-sm font-medium">
        {t(lang, "Fixed price:", "Precio fijo:")}{" "}
        <span className="font-mono font-semibold">
          {formatUsdc(formula.amount, { lang })} USDC
        </span>
      </p>
    );
  }

  if (formula.kind === "multiple") {
    return (
      <p className="text-sm font-medium">
        {t(lang, "Multiple:", "Múltiplo:")}{" "}
        <span className="font-mono font-semibold">x{formula.multiplier}</span>{" "}
        {t(
          lang,
          "of average streak monthly revenue",
          "del ingreso mensual promedio de la racha"
        )}
      </p>
    );
  }

  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-muted">
        {t(
          lang,
          "Monthly revenue tiers [min, max):",
          "Tabla por niveles de ingreso mensual [mín, máx):"
        )}
      </p>
      <div className="overflow-hidden rounded-lg border border-border-low">
        <table className="w-full text-left text-xs">
          <thead className="bg-cream/60 text-muted">
            <tr>
              <th className="px-3 py-1.5 font-medium">
                {t(lang, "From (incl.)", "Desde (incl.)")}
              </th>
              <th className="px-3 py-1.5 font-medium">
                {t(lang, "To (excl.)", "Hasta (excl.)")}
              </th>
              <th className="px-3 py-1.5 text-right font-medium">
                {t(lang, "Price", "Precio")}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-low">
            {formula.tiers.map((tier, idx) => (
              <tr key={idx}>
                <td className="px-3 py-1.5 font-mono tabular-nums">
                  {formatUsdc(tier.min, { lang })} USDC
                </td>
                <td className="px-3 py-1.5 font-mono tabular-nums">
                  {formatUsdc(tier.max, { lang })} USDC
                </td>
                <td className="px-3 py-1.5 text-right font-mono font-semibold tabular-nums">
                  {formatUsdc(tier.price, { lang })} USDC
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SplitBreakdownCard({
  split,
  platformFeeBps,
  splitDevBps,
  title,
  lang = "en",
}: {
  split: PaymentSplit;
  platformFeeBps: number;
  splitDevBps: number;
  title?: string;
  lang?: AppLang;
}) {
  const splitOpBps = 10_000 - splitDevBps;

  return (
    <div className="space-y-2.5 rounded-xl border border-border-low bg-cream/40 p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">
        {title ??
          t(
            lang,
            "Exact split in the same transaction",
            "División exacta en la misma transacción"
          )}
      </p>
      <div className="space-y-1.5 text-sm">
        <div className="flex items-center justify-between">
          <span className="text-muted">
            {t(lang, "Gross payment amount", "Monto bruto del cobro")}
          </span>
          <span className="font-mono font-semibold tabular-nums">
            {formatUsdc(split.gross, { lang })} USDC
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-muted">
            {t(lang, "Platform fee", "Comisión plataforma")} (
            {formatBpsPercent(platformFeeBps, lang)})
          </span>
          <span className="font-mono tabular-nums">
            {formatUsdc(split.fee, { lang })} USDC
          </span>
        </div>
        <div className="my-1 border-t border-border-low" />
        <div className="flex items-center justify-between">
          <span className="text-muted">
            Dev ({formatBpsPercent(splitDevBps, lang)} {t(lang, "of net", "del neto")})
          </span>
          <span className="font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
            {formatUsdc(split.dev, { lang })} USDC
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-muted">
            {t(lang, "Operator", "Operador")} ({formatBpsPercent(splitOpBps, lang)}{" "}
            {t(lang, "of net", "del neto")})
          </span>
          <span className="font-mono font-semibold tabular-nums text-sky-600 dark:text-sky-400">
            {formatUsdc(split.operator, { lang })} USDC
          </span>
        </div>
      </div>
      <p className="text-xs text-muted">
        {t(
          lang,
          "The program never holds funds: it transfers directly to the dev, operator, and Novate accounts.",
          "El program no retiene fondos: transfiere directo a las cuentas del dev, del operador y de Novate."
        )}
      </p>
    </div>
  );
}

/**
 * Tarjeta pública para Explorar: solo muestra la publicación (nada de negociaciones).
 */
export function ExploreDealCard({
  deal,
  lang,
}: {
  deal: Deal;
  lang: AppLang;
}) {
  const splitOpBps = 10_000 - deal.splitDevBps;

  return (
    <Link
      href={`/acuerdo?id=${deal.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-border-low bg-card transition hover:border-foreground/25"
    >
      <CoverImage src={deal.imageUrl} alt={deal.productName} size="card" />

      <div className="flex flex-1 flex-col justify-between p-5">
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <h3 className="truncate text-base font-bold tracking-tight group-hover:underline">
              {deal.productName}
            </h3>
            <CategoryBadge category={deal.category} lang={lang} />
          </div>

          <p className="line-clamp-2 min-h-[2.25rem] text-xs leading-relaxed text-muted">
            {deal.description ||
              t(
                lang,
                "No description provided.",
                "Sin descripción."
              )}
          </p>

          <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-border-low bg-cream/35 p-3 text-xs">
            <div>
              <p className="text-muted">
                {t(lang, "Operator share", "Para el operador")}
              </p>
              <p className="mt-0.5 font-bold tabular-nums text-sky-600 dark:text-sky-400">
                {formatBpsPercent(splitOpBps, lang)}
              </p>
            </div>
            <div>
              <p className="text-muted">
                {t(lang, "Goal / period", "Meta / período")}
              </p>
              <p className="mt-0.5 font-mono font-semibold tabular-nums">
                {formatUsdc(deal.threshold, { minDecimals: 0, lang })} USDC
              </p>
            </div>
            <div className="col-span-2">
              <p className="text-muted">{t(lang, "Buyout", "Compra")}</p>
              <p className="mt-0.5 truncate font-semibold">
                {formulaLabel(deal.priceFormula, lang)}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-border-low pt-3 text-xs text-muted">
          <span>
            {t(lang, "Period:", "Período:")}{" "}
            {formatDuration(deal.periodSecs, lang)} · v{deal.termsVersion}
          </span>
          <span className="font-semibold text-foreground">
            {t(lang, "View project →", "Ver proyecto →")}
          </span>
        </div>
      </div>
    </Link>
  );
}

// ============================================================================
// Formulario compartido de condiciones negociables (Publicar, Editar, Negociar)
// ============================================================================

export type TierFormRow = {
  min: string;
  max: string;
  price: string;
};

export type TermsFormState = {
  splitDevPercent: number;
  thresholdInput: string;
  requiredStreak: string;
  periodSecs: string;
  inactivitySecs: string;
  formulaKind: PriceFormula["kind"];
  fixedPriceInput: string;
  multiplierInput: string;
  tierRows: TierFormRow[];
};

function unitsToInputString(units: bigint): string {
  const whole = units / 1_000_000n;
  const frac = units % 1_000_000n;
  if (frac === 0n) return whole.toString();
  return `${whole.toString()}.${frac.toString().padStart(6, "0").replace(/0+$/, "")}`;
}

export function termsFormFromNegotiableTerms(
  terms: NegotiableTerms
): TermsFormState {
  const f = terms.priceFormula;
  return {
    splitDevPercent: Math.round(terms.splitDevBps / 100),
    thresholdInput: unitsToInputString(terms.threshold),
    requiredStreak: String(terms.requiredStreak),
    periodSecs: String(terms.periodSecs),
    inactivitySecs: String(terms.inactivitySecs),
    formulaKind: f.kind,
    fixedPriceInput: f.kind === "fixed" ? unitsToInputString(f.amount) : "2500",
    multiplierInput: f.kind === "multiple" ? String(f.multiplier) : "12",
    tierRows:
      f.kind === "tiers"
        ? f.tiers.map((tier) => ({
            min: unitsToInputString(tier.min),
            max: unitsToInputString(tier.max),
            price: unitsToInputString(tier.price),
          }))
        : [
            { min: "0", max: "500", price: "2000" },
            { min: "500", max: "2000", price: "6000" },
          ],
  };
}

export function defaultTermsFormState(): TermsFormState {
  return {
    splitDevPercent: 50,
    thresholdInput: "100",
    requiredStreak: "3",
    periodSecs: "60",
    inactivitySecs: "180",
    formulaKind: "fixed",
    fixedPriceInput: "2500",
    multiplierInput: "12",
    tierRows: [
      { min: "0", max: "500", price: "2000" },
      { min: "500", max: "2000", price: "6000" },
    ],
  };
}

export function parseTermsFormState(
  state: TermsFormState,
  lang: AppLang = "en"
): { terms: NegotiableTerms | null; error: string | null } {
  const threshold = parseUsdcToUnits(state.thresholdInput);
  if (threshold === null || threshold <= 0n) {
    return {
      terms: null,
      error: t(
        lang,
        "Threshold per period must be greater than 0 USDC.",
        "La meta por período debe ser mayor a 0 USDC."
      ),
    };
  }

  let priceFormula: PriceFormula;
  if (state.formulaKind === "fixed") {
    const amount = parseUsdcToUnits(state.fixedPriceInput);
    if (amount === null || amount <= 0n) {
      return {
        terms: null,
        error: t(
          lang,
          "Enter a valid fixed buyout price greater than 0 USDC.",
          "Ingresá un precio fijo válido mayor a 0 USDC."
        ),
      };
    }
    priceFormula = { kind: "fixed", amount };
  } else if (state.formulaKind === "multiple") {
    const multiplier = Number(state.multiplierInput);
    if (!Number.isInteger(multiplier) || multiplier < 1) {
      return {
        terms: null,
        error: t(
          lang,
          "Multiplier must be an integer >= 1.",
          "El multiplicador debe ser un entero mayor o igual a 1."
        ),
      };
    }
    priceFormula = { kind: "multiple", multiplier };
  } else {
    const tiers = [];
    for (let i = 0; i < state.tierRows.length; i += 1) {
      const row = state.tierRows[i];
      const min = parseUsdcToUnits(row.min);
      const max = parseUsdcToUnits(row.max);
      const price = parseUsdcToUnits(row.price);
      if (min === null || max === null || price === null) {
        return {
          terms: null,
          error: t(
            lang,
            `Tier ${i + 1}: enter valid min, max, and price in USDC.`,
            `Tramo ${i + 1}: completá mínimo, máximo y precio en USDC válidos.`
          ),
        };
      }
      tiers.push({ min, max, price });
    }
    priceFormula = { kind: "tiers", tiers };
  }

  const terms: NegotiableTerms = {
    splitDevBps: Math.round(state.splitDevPercent * 100),
    threshold,
    requiredStreak: Number(state.requiredStreak),
    periodSecs: Number(state.periodSecs),
    inactivitySecs: Number(state.inactivitySecs),
    priceFormula,
  };

  const err = validateNegotiableTerms(terms);
  if (err) return { terms: null, error: err };
  return { terms, error: null };
}

export function NegotiableTermsFormFields({
  value,
  onChange,
  lang,
  compact = false,
}: {
  value: TermsFormState;
  onChange: (next: TermsFormState) => void;
  lang: AppLang;
  compact?: boolean;
}) {
  const parsed = parseTermsFormState(value, lang);

  const handleAddTier = () => {
    if (value.tierRows.length >= 5) return;
    const last = value.tierRows[value.tierRows.length - 1];
    onChange({
      ...value,
      tierRows: [...value.tierRows, { min: last?.max || "0", max: "", price: "" }],
    });
  };

  const handleRemoveTier = (index: number) => {
    if (value.tierRows.length <= 1) return;
    onChange({
      ...value,
      tierRows: value.tierRows.filter((_, i) => i !== index),
    });
  };

  const handleTierChange = (
    index: number,
    field: keyof TierFormRow,
    val: string
  ) => {
    onChange({
      ...value,
      tierRows: value.tierRows.map((row, i) =>
        i === index ? { ...row, [field]: val } : row
      ),
    });
  };

  return (
    <div className={compact ? "space-y-4" : "space-y-5"}>
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold">
            {t(
              lang,
              "Net revenue split (after 3% Novate fee)",
              "Reparto del neto (después del 3% de Novate)"
            )}
          </span>
          <span className="font-mono font-semibold">
            {value.splitDevPercent}% Dev / {100 - value.splitDevPercent}%{" "}
            {t(lang, "Operator", "Operador")}
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={value.splitDevPercent}
          onChange={(e) =>
            onChange({ ...value, splitDevPercent: Number(e.target.value) })
          }
          className="w-full cursor-pointer accent-primary"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold">
            {t(lang, "Threshold per period (USDC)", "Meta por período (USDC)")}
          </label>
          <input
            type="text"
            inputMode="decimal"
            required
            value={value.thresholdInput}
            onChange={(e) =>
              onChange({ ...value, thresholdInput: e.target.value })
            }
            className="w-full rounded-xl border border-border bg-background px-3.5 py-2 font-mono text-sm outline-none transition focus:border-foreground"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold">
            {t(
              lang,
              "Consecutive periods to unlock buyout",
              "Períodos seguidos para compra"
            )}
          </label>
          <input
            type="number"
            min={1}
            max={24}
            required
            value={value.requiredStreak}
            onChange={(e) =>
              onChange({ ...value, requiredStreak: e.target.value })
            }
            className="w-full rounded-xl border border-border bg-background px-3.5 py-2 font-mono text-sm outline-none transition focus:border-foreground"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label className="font-semibold">
              {t(lang, "Period duration (sec.)", "Duración del período (seg.)")}
            </label>
            <span className="text-muted">
              {formatDuration(Number(value.periodSecs) || 0, lang)}
            </span>
          </div>
          <input
            type="number"
            min={1}
            required
            value={value.periodSecs}
            onChange={(e) =>
              onChange({ ...value, periodSecs: e.target.value })
            }
            className="w-full rounded-xl border border-border bg-background px-3.5 py-2 font-mono text-sm outline-none transition focus:border-foreground"
          />
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => onChange({ ...value, periodSecs: "60" })}
              className="cursor-pointer rounded-md border border-border-low bg-cream/60 px-2 py-0.5 text-[11px] font-medium hover:bg-cream"
            >
              60 s (Demo)
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...value, periodSecs: "2592000" })}
              className="cursor-pointer rounded-md border border-border-low bg-cream/60 px-2 py-0.5 text-[11px] font-medium hover:bg-cream"
            >
              {t(lang, "30 days", "30 días")}
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label className="font-semibold">
              {t(
                lang,
                "Inactivity timeout (sec.)",
                "Plazo máx. sin ventas (seg.)"
              )}
            </label>
            <span className="text-muted">
              {formatDuration(Number(value.inactivitySecs) || 0, lang)}
            </span>
          </div>
          <input
            type="number"
            min={1}
            required
            value={value.inactivitySecs}
            onChange={(e) =>
              onChange({ ...value, inactivitySecs: e.target.value })
            }
            className="w-full rounded-xl border border-border bg-background px-3.5 py-2 font-mono text-sm outline-none transition focus:border-foreground"
          />
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => onChange({ ...value, inactivitySecs: "90" })}
              className="cursor-pointer rounded-md border border-border-low bg-cream/60 px-2 py-0.5 text-[11px] font-medium hover:bg-cream"
            >
              90 s (Demo)
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...value, inactivitySecs: "3888000" })}
              className="cursor-pointer rounded-md border border-border-low bg-cream/60 px-2 py-0.5 text-[11px] font-medium hover:bg-cream"
            >
              {t(lang, "45 days", "45 días")}
            </button>
          </div>
        </div>
      </div>

      {/* Fórmula */}
      <div className="space-y-3">
        <p className="text-xs font-semibold">
          {t(lang, "Buyout price formula", "Fórmula del precio de compra")}
        </p>

        <div className="grid grid-cols-3 gap-2">
          {(
            [
              {
                kind: "fixed",
                label: t(lang, "Fixed price", "Precio fijo"),
              },
              {
                kind: "tiers",
                label: t(lang, "Tiered", "Por niveles"),
              },
              {
                kind: "multiple",
                label: t(lang, "Multiple", "Múltiplo"),
              },
            ] as const
          ).map((opt) => (
            <button
              key={opt.kind}
              type="button"
              onClick={() => onChange({ ...value, formulaKind: opt.kind })}
              className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                value.formulaKind === opt.kind
                  ? "border-foreground/20 bg-primary text-primary-foreground"
                  : "border-border-low bg-cream/40 text-muted hover:bg-cream hover:text-foreground"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {value.formulaKind === "fixed" && (
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold">
              {t(lang, "Fixed buyout amount (USDC)", "Monto fijo de compra (USDC)")}
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={value.fixedPriceInput}
              onChange={(e) =>
                onChange({ ...value, fixedPriceInput: e.target.value })
              }
              className="w-full rounded-xl border border-border bg-background px-3.5 py-2 font-mono text-sm outline-none transition focus:border-foreground"
            />
          </div>
        )}

        {value.formulaKind === "multiple" && (
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold">
              {t(
                lang,
                "Integer multiplier on monthly revenue (e.g. 12 = 12x)",
                "Multiplicador entero sobre el ingreso mensual (ej. 12 = x12)"
              )}
            </label>
            <input
              type="number"
              min={1}
              step={1}
              value={value.multiplierInput}
              onChange={(e) =>
                onChange({ ...value, multiplierInput: e.target.value })
              }
              className="w-full rounded-xl border border-border bg-background px-3.5 py-2 font-mono text-sm outline-none transition focus:border-foreground"
            />
          </div>
        )}

        {value.formulaKind === "tiers" && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-muted">
                {t(
                  lang,
                  "Up to 5 ordered tiers [min, max).",
                  "Hasta 5 tramos ordenados [mín, máx)."
                )}
              </p>
              <button
                type="button"
                onClick={handleAddTier}
                disabled={value.tierRows.length >= 5}
                className="cursor-pointer rounded-lg border border-border-low bg-cream/60 px-2.5 py-1 text-xs font-semibold transition hover:bg-cream disabled:opacity-40"
              >
                + {t(lang, "Tier", "Tramo")} ({value.tierRows.length}/5)
              </button>
            </div>

            <div className="space-y-2">
              {value.tierRows.map((row, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-2 rounded-xl border border-border-low bg-cream/30 p-2.5"
                >
                  <div>
                    <label className="mb-1 block text-[11px] text-muted">
                      {t(lang, "Min (USDC)", "Mín (USDC)")}
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={row.min}
                      onChange={(e) =>
                        handleTierChange(idx, "min", e.target.value)
                      }
                      className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-muted">
                      {t(lang, "Max (USDC)", "Máx (USDC)")}
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={row.max}
                      onChange={(e) =>
                        handleTierChange(idx, "max", e.target.value)
                      }
                      className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-muted">
                      {t(lang, "Price (USDC)", "Precio (USDC)")}
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={row.price}
                      onChange={(e) =>
                        handleTierChange(idx, "price", e.target.value)
                      }
                      className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveTier(idx)}
                    disabled={value.tierRows.length <= 1}
                    className="cursor-pointer rounded-lg border border-border-low px-2.5 py-1.5 text-xs text-destructive hover:bg-destructive/10 disabled:opacity-30"
                    title={t(lang, "Remove tier", "Quitar tramo")}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {parsed.error && (
          <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
            {parsed.error}
          </p>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// Selector/subida de imagen de portada con fallback a URL o header gris
// ============================================================================

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);
const MAX_IMAGE_BYTES = 1_048_576; // 1 MB

export function ImagePickerField({
  imageUrl,
  onChange,
  wallet,
  lang,
}: {
  imageUrl: string;
  onChange: (nextUrl: string) => void;
  wallet: UploadWallet | null;
  lang: AppLang;
}) {
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const imageBytes = utf8ByteLength(imageUrl.trim());

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploadError(null);

    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      setUploadError(
        t(
          lang,
          "Only JPG, PNG, or WebP images are allowed.",
          "Solo se permiten imágenes JPG, PNG o WebP."
        )
      );
      return;
    }

    if (file.size > MAX_IMAGE_BYTES) {
      setUploadError(
        t(
          lang,
          "Image exceeds the 1 MB limit.",
          "La imagen supera el límite de 1 MB."
        )
      );
      return;
    }

    if (!wallet) {
      setUploadError(
        t(
          lang,
          "Connect your wallet to upload an image, or paste an image URL below.",
          "Conectá tu wallet para subir una imagen, o pegá un link abajo."
        )
      );
      return;
    }

    setIsUploading(true);
    try {
      const url = await uploadImage(file, wallet);
      onChange(url);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setUploadError(msg);
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold">
          {t(lang, "Cover image (optional)", "Imagen de portada (opcional)")}
        </span>
        <span className="text-muted">
          {t(
            lang,
            "JPG, PNG or WebP up to 1 MB. Without an image, cards show a gray header.",
            "JPG, PNG o WebP hasta 1 MB. Sin imagen, la tarjeta muestra un header gris."
          )}
        </span>
      </div>

      <div className="overflow-hidden rounded-xl border border-border-low">
        <CoverImage src={imageUrl} alt="Cover preview" size="card" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="cursor-pointer rounded-xl border border-border-low bg-cream/60 px-3.5 py-2 text-xs font-semibold transition hover:bg-cream">
          {isUploading
            ? t(lang, "Uploading...", "Subiendo...")
            : t(lang, "Upload image", "Subir imagen")}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={isUploading}
            onChange={handleFileChange}
            className="sr-only"
          />
        </label>

        {imageUrl.trim().length > 0 && (
          <button
            type="button"
            onClick={() => {
              onChange("");
              setUploadError(null);
            }}
            className="cursor-pointer rounded-xl border border-border-low px-3 py-2 text-xs font-medium text-muted transition hover:bg-cream hover:text-foreground"
          >
            {t(lang, "Remove image", "Quitar imagen")}
          </button>
        )}
      </div>

      {uploadError && (
        <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
          {uploadError}{" "}
          {t(
            lang,
            "You can still publish with the gray header or paste an image URL below.",
            "Podés publicar igual con el header gris o pegando el link de una imagen abajo."
          )}
        </p>
      )}

      <div className="space-y-1">
        <div className="flex items-center justify-between text-xs">
          <label className="text-muted">
            {t(
              lang,
              "Or paste image URL (optional)",
              "O pegá un link de imagen (opcional)"
            )}
          </label>
          <span
            className={
              imageBytes > 200 ? "font-semibold text-destructive" : "text-muted"
            }
          >
            {imageBytes} / 200 bytes
          </span>
        </div>
        <input
          type="text"
          value={imageUrl}
          onChange={(e) => onChange(e.target.value)}
          placeholder="/api/image/... or https://..."
          className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-xs outline-none transition focus:border-foreground"
        />
      </div>
    </div>
  );
}
