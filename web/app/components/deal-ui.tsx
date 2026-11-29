"use client";

import {
  ArrowRight,
  ChevronDown,
  Image as ImageIcon,
  Plus,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useId,
  useState,
  type ChangeEvent,
  type ReactNode,
} from "react";
import { t } from "../lib/i18n";
import {
  categoryLabel,
  formatBpsPercent,
  formatDuration,
  formatUsdc,
  formulaLabel,
  parseUsdcToUnits,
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
import { localizeClientError } from "../lib/errors";
import { GeneratedCover } from "./generated-cover";
import { safeImageUrl } from "../lib/safe-url";
import { WALLET_SIGNED_EVENT } from "../lib/wallet/signer";
import { uploadImage, type UploadWallet } from "../lib/upload";
import {
  Button,
  Card,
  Chip,
  Field,
  FilterChip,
  Input,
  InsetSurface,
  StatusChip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  type SigningPhase,
} from "./ui";

/**
 * Coordina las fases visibles de firma ("Esperando la firma de tu wallet…" ->
 * "Confirmando en Solana…"). Pasa a "confirmando" recién cuando la wallet devuelve la firma
 * (evento `WALLET_SIGNED_EVENT` del signer), no por tiempo.
 */
export function useSigningPhase() {
  const [phase, setPhase] = useState<SigningPhase>("idle");

  // Siempre escuchando (no solo tras el render de "awaiting") para no perder una firma muy rápida.
  useEffect(() => {
    const onSigned = () =>
      setPhase((current) =>
        current === "awaiting_signature" ? "confirming" : current
      );
    window.addEventListener(WALLET_SIGNED_EVENT, onSigned);
    return () => window.removeEventListener(WALLET_SIGNED_EVENT, onSigned);
  }, []);

  const start = useCallback(() => setPhase("awaiting_signature"), []);

  const finish = useCallback(() => setPhase("idle"), []);

  const run = useCallback(
    async <T,>(fn: () => Promise<T>): Promise<T> => {
      start();
      try {
        return await fn();
      } finally {
        finish();
      }
    },
    [start, finish]
  );

  return { phase, start, finish, run };
}

export function CoverImage({
  src,
  alt,
  size = "card",
  seed,
  category,
  lang = "en",
}: {
  src: string;
  alt: string;
  size?: "card" | "detail";
  /** Con seed (el id del acuerdo), sin imagen se muestra una portada generada. */
  seed?: string;
  category?: DealCategory;
  lang?: AppLang;
}) {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const trimmed = safeImageUrl(src);
  const isLoaded = trimmed.length > 0 && loadedSrc === trimmed;
  const hasFailed = failedSrc === trimmed;
  const ratioClass =
    size === "detail" ? "aspect-video max-h-80 w-full" : "aspect-video w-full";

  return (
    <div
      className={`relative overflow-hidden bg-surface bg-[radial-gradient(ellipse_at_top_left,var(--accent-soft),transparent_70%)] ${ratioClass}`}
    >
      {(!trimmed || hasFailed) && seed && (
        <div className="absolute inset-0">
          <GeneratedCover
            seed={seed}
            name={alt}
            category={category}
            lang={lang}
            wide={size === "detail"}
          />
        </div>
      )}
      {(!trimmed || hasFailed) && !seed && (
        <div
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center text-muted-foreground/35"
        >
          <ImageIcon size={size === "detail" ? 36 : 26} strokeWidth={1.5} />
        </div>
      )}
      {trimmed.length > 0 && !hasFailed && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={trimmed}
          alt={alt}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoadedSrc(trimmed)}
          onError={() => setFailedSrc(trimmed)}
          className={`h-full w-full object-cover transition-opacity duration-200 ease-out motion-reduce:transition-none ${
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
  return <Chip size="sm">{categoryLabel(category, lang)}</Chip>;
}

export function StatusBadge({
  status,
  lang = "en",
}: {
  status: DealStatus;
  lang?: AppLang;
}) {
  return <StatusChip status={status} lang={lang} />;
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
      <p className="text-sm font-medium text-foreground">
        {t(lang, "Fixed price:", "Precio fijo:")}{" "}
        <span className="font-semibold tabular-nums">
          {formatUsdc(formula.amount, { lang })} USDC
        </span>
      </p>
    );
  }

  if (formula.kind === "multiple") {
    return (
      <p className="text-sm font-medium text-foreground">
        {t(lang, "Multiple:", "Múltiplo:")}{" "}
        <span className="font-semibold tabular-nums">
          {formula.multiplier}x
        </span>{" "}
        <span className="text-muted-foreground">
          {t(
            lang,
            "of average streak monthly revenue",
            "del ingreso mensual promedio de la racha"
          )}
        </span>
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">
        {t(
          lang,
          "Monthly revenue tiers [min, max):",
          "Tabla por niveles de ingreso mensual [mín, máx):"
        )}
      </p>
      <TableContainer>
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{t(lang, "From (incl.)", "Desde (incl.)")}</TableHead>
              <TableHead>{t(lang, "To (excl.)", "Hasta (excl.)")}</TableHead>
              <TableHead numeric>{t(lang, "Price", "Precio")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {formula.tiers.map((tier, idx) => (
              <TableRow key={idx}>
                <TableCell className="tabular-nums">
                  {formatUsdc(tier.min, { lang })} USDC
                </TableCell>
                <TableCell className="tabular-nums">
                  {formatUsdc(tier.max, { lang })} USDC
                </TableCell>
                <TableCell numeric className="font-semibold">
                  {formatUsdc(tier.price, { lang })} USDC
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </div>
  );
}

/** Barra visual de tres segmentos rotulados para representar el reparto de un cobro. */
export function SplitSegmentsBar({
  split,
  platformFeeBps,
  splitDevBps,
  lang = "en",
}: {
  split: PaymentSplit;
  platformFeeBps: number;
  splitDevBps: number;
  lang?: AppLang;
}) {
  const splitOpBps = 10_000 - splitDevBps;
  const grossNum = Number(split.gross);
  const feePct = grossNum > 0 ? (Number(split.fee) / grossNum) * 100 : 0;
  const devPct = grossNum > 0 ? (Number(split.dev) / grossNum) * 100 : 0;
  const opPct = grossNum > 0 ? Math.max(0, 100 - feePct - devPct) : 0;

  return (
    <div className="space-y-2.5">
      <div
        className="flex h-3 w-full overflow-hidden rounded-full border border-border bg-card"
        role="img"
        aria-label={t(
          lang,
          `Payment split: ${formatBpsPercent(platformFeeBps, lang)} platform, ${formatBpsPercent(splitDevBps, lang)} of net to dev, ${formatBpsPercent(splitOpBps, lang)} of net to operator`,
          `Reparto del cobro: ${formatBpsPercent(platformFeeBps, lang)} plataforma, ${formatBpsPercent(splitDevBps, lang)} del neto al dev, ${formatBpsPercent(splitOpBps, lang)} del neto al operador`
        )}
      >
        <div
          className="h-full bg-muted-foreground/45"
          style={{ width: `${feePct}%` }}
        />
        <div className="h-full bg-accent-ink" style={{ width: `${devPct}%` }} />
        <div className="h-full bg-accent" style={{ width: `${opPct}%` }} />
      </div>

      <div className="grid grid-cols-3 gap-2 text-xs">
        <div className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="size-2.5 shrink-0 rounded-full bg-muted-foreground/45"
          />
          <span className="truncate text-muted-foreground">
            {t(lang, "Novate", "Novate")} (
            {formatBpsPercent(platformFeeBps, lang)})
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="size-2.5 shrink-0 rounded-full bg-accent-ink"
          />
          <span className="truncate font-medium text-foreground">
            Dev ({formatBpsPercent(splitDevBps, lang)})
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="size-2.5 shrink-0 rounded-full border border-border-strong bg-accent"
          />
          <span className="truncate font-medium text-foreground">
            {t(lang, "Op.", "Op.")} ({formatBpsPercent(splitOpBps, lang)})
          </span>
        </div>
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
    <InsetSurface className="space-y-3 p-4">
      <p className="text-sm font-semibold text-foreground">
        {title ??
          t(
            lang,
            "Exact split in the same transaction",
            "División exacta en la misma transacción"
          )}
      </p>

      <SplitSegmentsBar
        split={split}
        platformFeeBps={platformFeeBps}
        splitDevBps={splitDevBps}
        lang={lang}
      />

      <div className="space-y-1.5 border-t border-border pt-2.5 text-sm">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-muted-foreground">
            {t(lang, "Gross payment amount", "Monto bruto del cobro")}
          </span>
          <span className="font-semibold tabular-nums text-foreground">
            {formatUsdc(split.gross, { lang })} USDC
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-muted-foreground">
            {t(lang, "Platform fee", "Comisión plataforma")} (
            {formatBpsPercent(platformFeeBps, lang)})
          </span>
          <span className="tabular-nums text-muted-foreground">
            {formatUsdc(split.fee, { lang })} USDC
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-muted-foreground">
            Dev ({formatBpsPercent(splitDevBps, lang)}{" "}
            {t(lang, "of net", "del neto")})
          </span>
          <span className="font-semibold tabular-nums text-accent-ink">
            {formatUsdc(split.dev, { lang })} USDC
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-muted-foreground">
            {t(lang, "Operator", "Operador")} (
            {formatBpsPercent(splitOpBps, lang)} {t(lang, "of net", "del neto")}
            )
          </span>
          <span className="font-semibold tabular-nums text-foreground">
            {formatUsdc(split.operator, { lang })} USDC
          </span>
        </div>
      </div>

      <p className="text-xs leading-relaxed text-muted-foreground">
        {t(
          lang,
          "The program never holds funds: it transfers directly to the dev, operator, and Novate accounts.",
          "El program no retiene fondos: transfiere directo a las cuentas del dev, del operador y de Novate."
        )}
      </p>
    </InsetSurface>
  );
}

/**
 * Tarjeta pública para Explorar: solo muestra la publicación (nada de negociaciones).
 */
export function ExploreDealCard({ deal, lang }: { deal: Deal; lang: AppLang }) {
  const splitOpBps = 10_000 - deal.splitDevBps;

  return (
    <Link
      href={`/acuerdo?id=${deal.id}`}
      className="group block rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <Card interactive className="flex h-full flex-col overflow-hidden">
        <CoverImage
          src={deal.imageUrl}
          alt={deal.productName}
          size="card"
          seed={deal.id}
          category={deal.category}
          lang={lang}
        />

        <div className="flex flex-1 flex-col justify-between gap-4 p-5">
          <div className="space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-display min-w-0 truncate text-lg font-semibold tracking-tight text-foreground transition-colors group-hover:text-accent-ink">
                {deal.productName}
              </h3>
              <CategoryBadge category={deal.category} lang={lang} />
            </div>

            <p className="line-clamp-2 min-h-[2.625rem] text-sm leading-relaxed text-muted-foreground">
              {deal.description ||
                t(lang, "No description provided.", "Sin descripción.")}
            </p>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-border pt-3.5 text-sm">
            <div className="min-w-0 truncate text-muted-foreground">
              <span className="font-semibold tabular-nums text-foreground">
                {t(
                  lang,
                  `Operator gets ${formatBpsPercent(splitOpBps, lang)}`,
                  `Operador recibe ${formatBpsPercent(splitOpBps, lang)}`
                )}
              </span>
              <span aria-hidden="true"> · </span>
              <span>{formulaLabel(deal.priceFormula, lang)}</span>
            </div>
            <ArrowRight
              size={16}
              strokeWidth={2}
              aria-hidden="true"
              className="shrink-0 text-muted-foreground transition-transform duration-150 ease-out group-hover:translate-x-0.5 group-hover:text-foreground motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
            />
          </div>
        </div>
      </Card>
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
  if (err) return { terms: null, error: localizeClientError(err, lang) };
  return { terms, error: null };
}

export function NegotiableTermsFormFields({
  value,
  onChange,
  lang,
  compact = false,
  advancedExtra,
  advancedDefaultOpen = true,
}: {
  value: TermsFormState;
  onChange: (next: TermsFormState) => void;
  lang: AppLang;
  compact?: boolean;
  advancedExtra?: ReactNode;
  advancedDefaultOpen?: boolean;
}) {
  const splitSliderId = useId();
  const parsed = parseTermsFormState(value, lang);

  const thresholdUnits = parseUsdcToUnits(value.thresholdInput);
  const thresholdError =
    thresholdUnits === null || thresholdUnits <= 0n
      ? t(lang, "Must be greater than 0 USDC.", "Debe ser mayor a 0 USDC.")
      : undefined;

  const streakNum = Number(value.requiredStreak);
  const streakError =
    !Number.isInteger(streakNum) || streakNum < 1 || streakNum > 24
      ? t(
          lang,
          "Enter an integer between 1 and 24.",
          "Ingresá un entero entre 1 y 24."
        )
      : undefined;

  const periodNum = Number(value.periodSecs);
  const periodError =
    !Number.isInteger(periodNum) || periodNum < 1
      ? t(lang, "Must be at least 1 second.", "Debe ser al menos 1 segundo.")
      : undefined;

  const inactivityNum = Number(value.inactivitySecs);
  const inactivityError =
    !Number.isInteger(inactivityNum) || inactivityNum < 1
      ? t(lang, "Must be at least 1 second.", "Debe ser al menos 1 segundo.")
      : undefined;

  const fixedUnits = parseUsdcToUnits(value.fixedPriceInput);
  const fixedPriceError =
    value.formulaKind === "fixed" && (fixedUnits === null || fixedUnits <= 0n)
      ? t(lang, "Must be greater than 0 USDC.", "Debe ser mayor a 0 USDC.")
      : undefined;

  const multNum = Number(value.multiplierInput);
  const multiplierError =
    value.formulaKind === "multiple" &&
    (!Number.isInteger(multNum) || multNum < 1)
      ? t(
          lang,
          "Enter an integer of 1 or more.",
          "Ingresá un entero mayor o igual a 1."
        )
      : undefined;

  const handleAddTier = () => {
    if (value.tierRows.length >= 5) return;
    const last = value.tierRows[value.tierRows.length - 1];
    onChange({
      ...value,
      tierRows: [
        ...value.tierRows,
        { min: last?.max || "0", max: "", price: "" },
      ],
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
      {/* Lo básico primero: reparto, meta y racha */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <label
            htmlFor={splitSliderId}
            className="text-sm font-medium text-foreground"
          >
            {t(
              lang,
              "Net revenue split (after 3% Novate fee)",
              "Reparto del neto (después del 3% de Novate)"
            )}
          </label>
          <span className="text-sm font-semibold tabular-nums text-foreground">
            {value.splitDevPercent}% Dev / {100 - value.splitDevPercent}%{" "}
            {t(lang, "Operator", "Operador")}
          </span>
        </div>
        <input
          id={splitSliderId}
          type="range"
          min={0}
          max={100}
          step={1}
          value={value.splitDevPercent}
          onChange={(e) =>
            onChange({ ...value, splitDevPercent: Number(e.target.value) })
          }
          className="h-2 w-full cursor-pointer accent-accent-ink"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={t(lang, "Goal per period (USDC)", "Meta por período (USDC)")}
          hint={t(
            lang,
            "Minimum revenue per period to count toward the buyout streak.",
            "Facturación mínima por período para sumar a la racha."
          )}
          error={thresholdError}
          required
        >
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              type="text"
              inputMode="decimal"
              required
              invalid={invalid}
              aria-describedby={describedBy}
              value={value.thresholdInput}
              onChange={(e) =>
                onChange({ ...value, thresholdInput: e.target.value })
              }
              className="tabular-nums"
            />
          )}
        </Field>

        <Field
          label={t(
            lang,
            "Consecutive periods to unlock buyout",
            "Períodos seguidos para compra"
          )}
          hint={t(
            lang,
            "Between 1 and 24 consecutive periods meeting the goal.",
            "Entre 1 y 24 períodos seguidos cumpliendo la meta."
          )}
          error={streakError}
          required
        >
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              type="number"
              min={1}
              max={24}
              required
              invalid={invalid}
              aria-describedby={describedBy}
              value={value.requiredStreak}
              onChange={(e) =>
                onChange({ ...value, requiredStreak: e.target.value })
              }
              className="tabular-nums"
            />
          )}
        </Field>
      </div>

      {/* Divulgación progresiva: Opciones avanzadas (período, plazo, fórmula y extras) */}
      <details
        open={advancedDefaultOpen}
        className="group rounded-xl border border-border bg-surface/60"
      >
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 py-2.5 text-sm font-semibold text-foreground select-none">
          <span>
            {t(
              lang,
              "Advanced options (period, timeout & buyout formula)",
              "Opciones avanzadas (período, plazo y fórmula)"
            )}
          </span>
          <ChevronDown
            size={16}
            strokeWidth={2}
            aria-hidden="true"
            className="shrink-0 text-muted-foreground transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none"
          />
        </summary>

        <div className="space-y-4 border-t border-border p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Field
                label={t(
                  lang,
                  "Period duration (sec.)",
                  "Duración del período (seg.)"
                )}
                labelAside={
                  <span className="tabular-nums">
                    {formatDuration(Number(value.periodSecs) || 0, lang)}
                  </span>
                }
                error={periodError}
                required
              >
                {({ id, describedBy, invalid }) => (
                  <Input
                    id={id}
                    type="number"
                    min={1}
                    required
                    invalid={invalid}
                    aria-describedby={describedBy}
                    value={value.periodSecs}
                    onChange={(e) =>
                      onChange({ ...value, periodSecs: e.target.value })
                    }
                    className="tabular-nums"
                  />
                )}
              </Field>
              <div className="flex flex-wrap gap-1.5">
                <FilterChip
                  active={value.periodSecs === "60"}
                  onClick={() => onChange({ ...value, periodSecs: "60" })}
                >
                  60 s (Demo)
                </FilterChip>
                <FilterChip
                  active={value.periodSecs === "2592000"}
                  onClick={() => onChange({ ...value, periodSecs: "2592000" })}
                >
                  {t(lang, "30 days", "30 días")}
                </FilterChip>
              </div>
            </div>

            <div className="space-y-2">
              <Field
                label={t(
                  lang,
                  "Inactivity timeout (sec.)",
                  "Plazo máx. sin ventas (seg.)"
                )}
                labelAside={
                  <span className="tabular-nums">
                    {formatDuration(Number(value.inactivitySecs) || 0, lang)}
                  </span>
                }
                error={inactivityError}
                required
              >
                {({ id, describedBy, invalid }) => (
                  <Input
                    id={id}
                    type="number"
                    min={1}
                    required
                    invalid={invalid}
                    aria-describedby={describedBy}
                    value={value.inactivitySecs}
                    onChange={(e) =>
                      onChange({ ...value, inactivitySecs: e.target.value })
                    }
                    className="tabular-nums"
                  />
                )}
              </Field>
              <div className="flex flex-wrap gap-1.5">
                <FilterChip
                  active={value.inactivitySecs === "90"}
                  onClick={() => onChange({ ...value, inactivitySecs: "90" })}
                >
                  90 s (Demo)
                </FilterChip>
                <FilterChip
                  active={value.inactivitySecs === "3888000"}
                  onClick={() =>
                    onChange({ ...value, inactivitySecs: "3888000" })
                  }
                >
                  {t(lang, "45 days", "45 días")}
                </FilterChip>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <p className="text-sm font-medium text-foreground">
              {t(lang, "Buyout price formula", "Fórmula del precio de compra")}
            </p>

            <div className="flex flex-wrap gap-2">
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
                <FilterChip
                  key={opt.kind}
                  active={value.formulaKind === opt.kind}
                  onClick={() => onChange({ ...value, formulaKind: opt.kind })}
                >
                  {opt.label}
                </FilterChip>
              ))}
            </div>

            {value.formulaKind === "fixed" && (
              <Field
                label={t(
                  lang,
                  "Fixed buyout amount (USDC)",
                  "Monto fijo de compra (USDC)"
                )}
                error={fixedPriceError}
                required
              >
                {({ id, describedBy, invalid }) => (
                  <Input
                    id={id}
                    type="text"
                    inputMode="decimal"
                    invalid={invalid}
                    aria-describedby={describedBy}
                    value={value.fixedPriceInput}
                    onChange={(e) =>
                      onChange({ ...value, fixedPriceInput: e.target.value })
                    }
                    className="tabular-nums"
                  />
                )}
              </Field>
            )}

            {value.formulaKind === "multiple" && (
              <Field
                label={t(
                  lang,
                  "Integer multiplier on monthly revenue (e.g. 12 = 12x)",
                  "Multiplicador entero sobre el ingreso mensual (ej. 12 = 12x)"
                )}
                error={multiplierError}
                required
              >
                {({ id, describedBy, invalid }) => (
                  <Input
                    id={id}
                    type="number"
                    min={1}
                    step={1}
                    invalid={invalid}
                    aria-describedby={describedBy}
                    value={value.multiplierInput}
                    onChange={(e) =>
                      onChange({ ...value, multiplierInput: e.target.value })
                    }
                    className="tabular-nums"
                  />
                )}
              </Field>
            )}

            {value.formulaKind === "tiers" && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">
                    {t(
                      lang,
                      "Up to 5 ordered tiers [min, max).",
                      "Hasta 5 tramos ordenados [mín, máx)."
                    )}
                  </p>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleAddTier}
                    disabled={value.tierRows.length >= 5}
                  >
                    <Plus size={14} strokeWidth={2} aria-hidden="true" />
                    <span>
                      {t(lang, "Add tier", "Agregar tramo")} (
                      {value.tierRows.length}/5)
                    </span>
                  </Button>
                </div>

                <div className="space-y-2">
                  {value.tierRows.map((row, idx) => (
                    <InsetSurface
                      key={idx}
                      className="grid grid-cols-1 gap-2 bg-card p-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end"
                    >
                      <Field label={t(lang, "Min (USDC)", "Mín (USDC)")}>
                        {({ id }) => (
                          <Input
                            id={id}
                            type="text"
                            inputMode="decimal"
                            value={row.min}
                            onChange={(e) =>
                              handleTierChange(idx, "min", e.target.value)
                            }
                            className="tabular-nums"
                          />
                        )}
                      </Field>
                      <Field label={t(lang, "Max (USDC)", "Máx (USDC)")}>
                        {({ id }) => (
                          <Input
                            id={id}
                            type="text"
                            inputMode="decimal"
                            value={row.max}
                            onChange={(e) =>
                              handleTierChange(idx, "max", e.target.value)
                            }
                            className="tabular-nums"
                          />
                        )}
                      </Field>
                      <Field label={t(lang, "Price (USDC)", "Precio (USDC)")}>
                        {({ id }) => (
                          <Input
                            id={id}
                            type="text"
                            inputMode="decimal"
                            value={row.price}
                            onChange={(e) =>
                              handleTierChange(idx, "price", e.target.value)
                            }
                            className="tabular-nums"
                          />
                        )}
                      </Field>
                      <Button
                        type="button"
                        variant="outline-destructive"
                        size="icon"
                        onClick={() => handleRemoveTier(idx)}
                        disabled={value.tierRows.length <= 1}
                        aria-label={t(lang, "Remove tier", "Quitar tramo")}
                        title={t(lang, "Remove tier", "Quitar tramo")}
                      >
                        <Trash2 size={15} strokeWidth={2} aria-hidden="true" />
                      </Button>
                    </InsetSurface>
                  ))}
                </div>
              </div>
            )}
          </div>

          {advancedExtra}

          {parsed.error && (
            <p
              role="alert"
              className="rounded-xl border border-status-danger-border bg-status-danger-bg px-3.5 py-2.5 text-xs font-medium text-status-danger-fg"
            >
              {parsed.error}
            </p>
          )}
        </div>
      </details>
    </div>
  );
}

// ============================================================================
// Selector/subida de imagen de portada con fallback a URL o fondo neutro
// ============================================================================

const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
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
  const fileInputId = useId();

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
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm font-medium text-foreground">
          {t(lang, "Cover image (optional)", "Imagen de portada (opcional)")}
        </span>
        <span className="text-xs text-muted-foreground">
          {t(
            lang,
            "JPG, PNG or WebP up to 1 MB.",
            "JPG, PNG o WebP hasta 1 MB."
          )}
        </span>
      </div>

      <div className="overflow-hidden rounded-xl border border-border">
        <CoverImage src={imageUrl} alt="Cover preview" size="card" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label
          htmlFor={fileInputId}
          className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full border border-border bg-card px-5 py-2.5 text-sm font-semibold text-foreground transition-colors duration-150 hover:border-border-strong hover:bg-surface focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring motion-reduce:transition-none"
        >
          <Upload size={15} strokeWidth={2} aria-hidden="true" />
          <span>
            {isUploading
              ? t(lang, "Uploading…", "Subiendo…")
              : t(lang, "Upload image", "Subir imagen")}
          </span>
          <input
            id={fileInputId}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={isUploading}
            onChange={handleFileChange}
            className="sr-only"
          />
        </label>

        {imageUrl.trim().length > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="md"
            onClick={() => {
              onChange("");
              setUploadError(null);
            }}
          >
            <X size={15} strokeWidth={2} aria-hidden="true" />
            <span>{t(lang, "Remove image", "Quitar imagen")}</span>
          </Button>
        )}
      </div>

      {uploadError && (
        <p
          role="alert"
          className="rounded-xl border border-status-waiting-border bg-status-waiting-bg px-3.5 py-2.5 text-xs font-medium text-status-waiting-fg"
        >
          {uploadError}{" "}
          {t(
            lang,
            "You can still publish with the neutral header or paste an image URL below.",
            "Podés publicar igual sin portada o pegando el link de una imagen abajo."
          )}
        </p>
      )}

      <Field
        label={t(
          lang,
          "Or paste image URL (optional)",
          "O pegá un link de imagen (opcional)"
        )}
        labelAside={
          <span
            className={
              imageBytes > 200
                ? "font-semibold tabular-nums text-status-danger-fg"
                : "tabular-nums"
            }
          >
            {imageBytes} / 200 bytes
          </span>
        }
        error={
          imageBytes > 200
            ? t(
                lang,
                "Image URL exceeds 200 bytes.",
                "El link de la imagen supera los 200 bytes."
              )
            : undefined
        }
      >
        {({ id, describedBy, invalid }) => (
          <Input
            id={id}
            type="text"
            invalid={invalid}
            aria-describedby={describedBy}
            value={imageUrl}
            onChange={(e) => onChange(e.target.value)}
            placeholder="/api/image/... or https://..."
          />
        )}
      </Field>
    </div>
  );
}
