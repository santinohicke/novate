"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useCluster } from "../components/cluster-context";
import { SplitBreakdownCard } from "../components/deal-ui";
import { NovateShell } from "../components/novate-shell";
import { parseTransactionError } from "../lib/errors";
import { ellipsify } from "../lib/explorer";
import {
  DEFAULT_PLATFORM_FEE_BPS,
  DEFAULT_USDC_MINT,
  IS_MOCK_MODE,
  USDC_UNIT,
  calculatePaymentSplit,
  formatBpsPercent,
  formatDuration,
  formatUsdc,
  parseUsdcToUnits,
  useActiveIdentity,
  useNovateClient,
  utf8ByteLength,
  validatePriceFormula,
  type PriceFormula,
} from "../lib/novate";

type FormulaKind = PriceFormula["kind"];

type TierFormRow = {
  min: string;
  max: string;
  price: string;
};

function parseFormulaFromForm(
  formulaKind: FormulaKind,
  fixedPriceInput: string,
  multiplierInput: string,
  tierRows: TierFormRow[]
): { formula: PriceFormula | null; error: string | null } {
  if (formulaKind === "fixed") {
    const amount = parseUsdcToUnits(fixedPriceInput);
    if (amount === null || amount <= 0n) {
      return {
        formula: null,
        error: "Ingresá un precio fijo válido mayor a 0 USDC.",
      };
    }
    const formula: PriceFormula = { kind: "fixed", amount };
    return { formula, error: validatePriceFormula(formula) };
  }

  if (formulaKind === "multiple") {
    const multiplier = Number(multiplierInput);
    if (!Number.isInteger(multiplier) || multiplier < 1) {
      return {
        formula: null,
        error: "El multiplicador debe ser un entero mayor o igual a 1.",
      };
    }
    const formula: PriceFormula = { kind: "multiple", multiplier };
    return { formula, error: validatePriceFormula(formula) };
  }

  const tiers = [];
  for (let i = 0; i < tierRows.length; i += 1) {
    const row = tierRows[i];
    const min = parseUsdcToUnits(row.min);
    const max = parseUsdcToUnits(row.max);
    const price = parseUsdcToUnits(row.price);
    if (min === null || max === null || price === null) {
      return {
        formula: null,
        error: `Tramo ${i + 1}: completá mínimo, máximo y precio en USDC válidos.`,
      };
    }
    tiers.push({ min, max, price });
  }
  const formula: PriceFormula = { kind: "tiers", tiers };
  return { formula, error: validatePriceFormula(formula) };
}

export default function CreateDealPage() {
  const router = useRouter();
  const identity = useActiveIdentity();
  const client = useNovateClient();
  const { getExplorerUrl } = useCluster();

  const [productName, setProductName] = useState("");
  const [productUrl, setProductUrl] = useState("");
  const [mint, setMint] = useState(DEFAULT_USDC_MINT);
  const [splitDevPercent, setSplitDevPercent] = useState(50);
  const [thresholdInput, setThresholdInput] = useState("100");
  const [requiredStreak, setRequiredStreak] = useState("3");
  const [periodSecs, setPeriodSecs] = useState("60");
  const [inactivitySecs, setInactivitySecs] = useState("180");

  const [formulaKind, setFormulaKind] = useState<FormulaKind>("fixed");
  const [fixedPriceInput, setFixedPriceInput] = useState("2500");
  const [multiplierInput, setMultiplierInput] = useState("12");
  const [tierRows, setTierRows] = useState<TierFormRow[]>([
    { min: "0", max: "500", price: "2000" },
    { min: "500", max: "2000", price: "6000" },
  ]);

  const [isSubmitting, setIsSubmitting] = useState(false);

  const nameBytes = utf8ByteLength(productName.trim());
  const urlBytes = utf8ByteLength(productUrl.trim());
  const splitDevBps = Math.round(splitDevPercent * 100);

  const sampleSplit = useMemo(
    () =>
      calculatePaymentSplit(
        100n * USDC_UNIT,
        DEFAULT_PLATFORM_FEE_BPS,
        splitDevBps
      ),
    [splitDevBps]
  );

  const parsedFormula = parseFormulaFromForm(
    formulaKind,
    fixedPriceInput,
    multiplierInput,
    tierRows
  );

  const handleAddTier = () => {
    if (tierRows.length >= 5) return;
    const last = tierRows[tierRows.length - 1];
    const nextMin = last?.max || "0";
    setTierRows([...tierRows, { min: nextMin, max: "", price: "" }]);
  };

  const handleRemoveTier = (index: number) => {
    if (tierRows.length <= 1) return;
    setTierRows(tierRows.filter((_, i) => i !== index));
  };

  const handleTierChange = (
    index: number,
    field: keyof TierFormRow,
    value: string
  ) => {
    setTierRows(
      tierRows.map((row, i) => (i === index ? { ...row, [field]: value } : row))
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!identity.address) {
      toast.error("Conectá tu wallet para publicar el acuerdo.");
      return;
    }

    const threshold = parseUsdcToUnits(thresholdInput);
    if (threshold === null || threshold <= 0n) {
      toast.error("La meta por período debe ser mayor a 0 USDC.");
      return;
    }

    const streakNum = Number(requiredStreak);
    const periodNum = Number(periodSecs);
    const inactivityNum = Number(inactivitySecs);

    if (!parsedFormula.formula || parsedFormula.error) {
      toast.error(parsedFormula.error ?? "Revisá la fórmula de precio.");
      return;
    }

    setIsSubmitting(true);
    try {
      const { deal, signature } = await client.createDeal(
        {
          productName,
          productUrl,
          mint,
          splitDevBps,
          threshold,
          requiredStreak: streakNum,
          periodSecs: periodNum,
          inactivitySecs: inactivityNum,
          priceFormula: parsedFormula.formula,
        },
        identity.address
      );
      toast.success(`Acuerdo "${deal.productName}" publicado.`, {
        description: !IS_MOCK_MODE ? (
          <a
            href={getExplorerUrl(`/tx/${signature}`)}
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            Ver transacción en Explorer
          </a>
        ) : undefined,
      });
      router.push(`/acuerdo?id=${deal.id}`);
    } catch (err) {
      toast.error(parseTransactionError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <NovateShell>
      <div className="space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Pantalla del Dev
          </p>
          <h1 className="mt-1 text-2xl font-black tracking-tight md:text-3xl">
            Publicar nuevo acuerdo
          </h1>
          <p className="mt-1 text-sm text-muted">
            Definí el producto, el reparto de ingresos en USDC, las metas y la
            fórmula de compra. Una vez creado, las reglas no se pueden cambiar.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="grid gap-6 lg:grid-cols-[1.4fr_1fr]"
        >
          {/* Formulario principal */}
          <div className="space-y-6">
            {/* Producto */}
            <section className="space-y-4 rounded-2xl border border-border-low bg-card p-5">
              <h2 className="text-sm font-bold uppercase tracking-wide text-muted">
                1. Producto y token
              </h2>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="productName" className="font-semibold">
                    Nombre del producto
                  </label>
                  <span
                    className={
                      nameBytes > 32
                        ? "font-semibold text-destructive"
                        : "text-muted"
                    }
                  >
                    {nameBytes} / 32 bytes
                  </span>
                </div>
                <input
                  id="productName"
                  type="text"
                  required
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder="Ej. Bot de Alertas Telegram"
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm outline-none transition focus:border-foreground"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="productUrl" className="font-semibold">
                    URL del producto
                  </label>
                  <span
                    className={
                      urlBytes > 128
                        ? "font-semibold text-destructive"
                        : "text-muted"
                    }
                  >
                    {urlBytes} / 128 bytes
                  </span>
                </div>
                <input
                  id="productUrl"
                  type="url"
                  required
                  value={productUrl}
                  onChange={(e) => setProductUrl(e.target.value)}
                  placeholder="https://mi-producto.dev"
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm outline-none transition focus:border-foreground"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="mint" className="block text-xs font-semibold">
                  Mint del token de cobro (USDC de prueba)
                </label>
                <input
                  id="mint"
                  type="text"
                  required
                  value={mint}
                  onChange={(e) => setMint(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 font-mono text-xs outline-none transition focus:border-foreground"
                />
              </div>
            </section>

            {/* Reparto y metas */}
            <section className="space-y-4 rounded-2xl border border-border-low bg-card p-5">
              <h2 className="text-sm font-bold uppercase tracking-wide text-muted">
                2. Reparto, metas y plazos
              </h2>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold">
                    Reparto del neto (después del 3% de Novate)
                  </span>
                  <span className="font-mono font-semibold">
                    {splitDevPercent}% Dev / {100 - splitDevPercent}% Operador
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={splitDevPercent}
                  onChange={(e) => setSplitDevPercent(Number(e.target.value))}
                  className="w-full cursor-pointer accent-primary"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="threshold"
                    className="block text-xs font-semibold"
                  >
                    Meta por período (USDC)
                  </label>
                  <input
                    id="threshold"
                    type="text"
                    inputMode="decimal"
                    required
                    value={thresholdInput}
                    onChange={(e) => setThresholdInput(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 font-mono text-sm outline-none transition focus:border-foreground"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="requiredStreak"
                    className="block text-xs font-semibold"
                  >
                    Períodos seguidos para compra
                  </label>
                  <input
                    id="requiredStreak"
                    type="number"
                    min={1}
                    max={24}
                    required
                    value={requiredStreak}
                    onChange={(e) => setRequiredStreak(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 font-mono text-sm outline-none transition focus:border-foreground"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="periodSecs" className="font-semibold">
                      Duración del período (seg.)
                    </label>
                    <span className="text-muted">
                      {formatDuration(Number(periodSecs) || 0)}
                    </span>
                  </div>
                  <input
                    id="periodSecs"
                    type="number"
                    min={1}
                    required
                    value={periodSecs}
                    onChange={(e) => setPeriodSecs(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 font-mono text-sm outline-none transition focus:border-foreground"
                  />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setPeriodSecs("60")}
                      className="cursor-pointer rounded-md border border-border-low bg-cream/60 px-2 py-0.5 text-[11px] font-medium hover:bg-cream"
                    >
                      60 s (Demo)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPeriodSecs("2592000")}
                      className="cursor-pointer rounded-md border border-border-low bg-cream/60 px-2 py-0.5 text-[11px] font-medium hover:bg-cream"
                    >
                      30 días
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="inactivitySecs" className="font-semibold">
                      Plazo máx. sin ventas (seg.)
                    </label>
                    <span className="text-muted">
                      {formatDuration(Number(inactivitySecs) || 0)}
                    </span>
                  </div>
                  <input
                    id="inactivitySecs"
                    type="number"
                    min={1}
                    required
                    value={inactivitySecs}
                    onChange={(e) => setInactivitySecs(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 font-mono text-sm outline-none transition focus:border-foreground"
                  />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setInactivitySecs("90")}
                      className="cursor-pointer rounded-md border border-border-low bg-cream/60 px-2 py-0.5 text-[11px] font-medium hover:bg-cream"
                    >
                      90 s (Demo)
                    </button>
                    <button
                      type="button"
                      onClick={() => setInactivitySecs("3888000")}
                      className="cursor-pointer rounded-md border border-border-low bg-cream/60 px-2 py-0.5 text-[11px] font-medium hover:bg-cream"
                    >
                      45 días
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Fórmula de precio de compra */}
            <section className="space-y-4 rounded-2xl border border-border-low bg-card p-5">
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wide text-muted">
                  3. Fórmula del precio de compra
                </h2>
                <p className="mt-1 text-xs text-muted">
                  El ingreso mensual que usan las fórmulas es el promedio de los
                  períodos de la racha que habilitó la compra.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { kind: "fixed", label: "Precio fijo" },
                    { kind: "tiers", label: "Por niveles" },
                    { kind: "multiple", label: "Múltiplo" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.kind}
                    type="button"
                    onClick={() => setFormulaKind(opt.kind)}
                    className={`cursor-pointer rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                      formulaKind === opt.kind
                        ? "border-foreground/20 bg-primary text-primary-foreground"
                        : "border-border-low bg-cream/40 text-muted hover:bg-cream hover:text-foreground"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {formulaKind === "fixed" && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="fixedPrice"
                    className="block text-xs font-semibold"
                  >
                    Monto fijo de compra (USDC)
                  </label>
                  <input
                    id="fixedPrice"
                    type="text"
                    inputMode="decimal"
                    value={fixedPriceInput}
                    onChange={(e) => setFixedPriceInput(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 font-mono text-sm outline-none transition focus:border-foreground"
                  />
                </div>
              )}

              {formulaKind === "multiple" && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="multiplier"
                    className="block text-xs font-semibold"
                  >
                    Multiplicador entero sobre el ingreso mensual (ej. 12 = x12)
                  </label>
                  <input
                    id="multiplier"
                    type="number"
                    min={1}
                    step={1}
                    value={multiplierInput}
                    onChange={(e) => setMultiplierInput(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 font-mono text-sm outline-none transition focus:border-foreground"
                  />
                </div>
              )}

              {formulaKind === "tiers" && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-muted">
                      Hasta 5 tramos ordenados [mín, máx). Si el ingreso cae en
                      el borde, toma el tramo superior.
                    </p>
                    <button
                      type="button"
                      onClick={handleAddTier}
                      disabled={tierRows.length >= 5}
                      className="cursor-pointer rounded-lg border border-border-low bg-cream/60 px-2.5 py-1 text-xs font-semibold transition hover:bg-cream disabled:opacity-40"
                    >
                      + Tramo ({tierRows.length}/5)
                    </button>
                  </div>

                  <div className="space-y-2">
                    {tierRows.map((row, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-2 rounded-xl border border-border-low bg-cream/30 p-2.5"
                      >
                        <div>
                          <label className="mb-1 block text-[11px] text-muted">
                            Mín (USDC)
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
                            Máx (USDC)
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
                            Precio (USDC)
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
                          disabled={tierRows.length <= 1}
                          className="cursor-pointer rounded-lg border border-border-low px-2.5 py-1.5 text-xs text-destructive hover:bg-destructive/10 disabled:opacity-30"
                          title="Quitar tramo"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {parsedFormula.error && (
                <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
                  {parsedFormula.error}
                </p>
              )}
            </section>
          </div>

          {/* Resumen lateral */}
          <aside className="space-y-5">
            <div className="sticky top-6 space-y-5">
              <div className="space-y-4 rounded-2xl border border-border-low bg-card p-5">
                <h2 className="text-sm font-bold uppercase tracking-wide text-muted">
                  Resumen del acuerdo
                </h2>

                <div className="space-y-2 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-muted">Wallet Dev</span>
                    <span className="font-mono font-medium">
                      {identity.address
                        ? ellipsify(identity.address, 4)
                        : "Sin conectar"}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted">Comisión Novate</span>
                    <span className="font-mono font-semibold">
                      {formatBpsPercent(DEFAULT_PLATFORM_FEE_BPS)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted">Reparto neto</span>
                    <span className="font-mono font-semibold">
                      {formatBpsPercent(splitDevBps)} dev /{" "}
                      {formatBpsPercent(10_000 - splitDevBps)} op.
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted">Compra habilitada tras</span>
                    <span className="font-semibold">
                      {requiredStreak || "—"} períodos ≥{" "}
                      {(() => {
                        const t = parseUsdcToUnits(thresholdInput);
                        return t !== null ? `${formatUsdc(t)} USDC` : "—";
                      })()}
                    </span>
                  </div>
                </div>

                <SplitBreakdownCard
                  split={sampleSplit}
                  platformFeeBps={DEFAULT_PLATFORM_FEE_BPS}
                  splitDevBps={splitDevBps}
                  title="Simulación de un cobro de 100 USDC"
                />

                {!identity.address && (
                  <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
                    Conectá tu wallet arriba a la derecha para firmar y crear el
                    acuerdo on-chain.
                  </p>
                )}

                <button
                  type="submit"
                  disabled={
                    isSubmitting ||
                    Boolean(parsedFormula.error) ||
                    !identity.address
                  }
                  className="w-full cursor-pointer rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground shadow-xs transition hover:bg-primary/90 disabled:pointer-events-none disabled:opacity-50"
                >
                  {isSubmitting ? "Publicando acuerdo..." : "Crear acuerdo"}
                </button>
              </div>
            </div>
          </aside>
        </form>
      </div>
    </NovateShell>
  );
}
