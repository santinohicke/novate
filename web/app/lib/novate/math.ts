import {
  DEAL_CATEGORIES,
  USDC_DECIMALS,
  USDC_UNIT,
  type BuyoutCalculation,
  type Deal,
  type DealCategory,
  type DealStatus,
  type NegotiableTerms,
  type PaymentSplit,
  type PriceFormula,
  type ProjectedDealState,
} from "./types";

export type AppLang = "en" | "es";

export function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

export function isValidCategory(category: number): category is DealCategory {
  return Number.isInteger(category) && category >= 0 && category <= 5;
}

export function categoryLabel(
  category: DealCategory,
  lang: AppLang = "en"
): string {
  const found = DEAL_CATEGORIES.find((c) => c.value === category);
  if (!found) return lang === "en" ? "Other" : "Otro";
  return lang === "en" ? found.labelEn : found.labelEs;
}

/**
 * Parsea un monto en USDC (acepta punto o coma decimal, hasta 6 decimales)
 * a unidades mínimas enteras (`bigint`), evitando errores de punto flotante.
 */
export function parseUsdcToUnits(raw: string): bigint | null {
  const normalized = raw.trim().replace(",", ".");
  if (!normalized || !/^\d+(\.\d+)?$/.test(normalized)) {
    return null;
  }
  const [wholePart, fracPart = ""] = normalized.split(".");
  if (fracPart.length > USDC_DECIMALS) {
    return null;
  }
  const paddedFrac = fracPart.padEnd(USDC_DECIMALS, "0");
  try {
    return BigInt(wholePart) * USDC_UNIT + BigInt(paddedFrac);
  } catch {
    return null;
  }
}

export function formatUsdc(
  units: bigint,
  options?: { minDecimals?: number; maxDecimals?: number; lang?: AppLang }
): string {
  const minDecimals = options?.minDecimals ?? 2;
  const maxDecimals = options?.maxDecimals ?? 6;
  const lang = options?.lang ?? "en";
  const negative = units < 0n;
  const abs = negative ? -units : units;

  const whole = abs / USDC_UNIT;
  const frac = abs % USDC_UNIT;

  const fracStr = frac.toString().padStart(USDC_DECIMALS, "0");
  let trimmed = fracStr.replace(/0+$/, "");
  if (trimmed.length > maxDecimals) {
    trimmed = trimmed.slice(0, maxDecimals);
  }
  if (trimmed.length < minDecimals) {
    trimmed = trimmed.padEnd(minDecimals, "0");
  }

  const thousandsSep = lang === "en" ? "," : ".";
  const decimalSep = lang === "en" ? "." : ",";
  const wholeFormatted = whole
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, thousandsSep);

  const sign = negative ? "-" : "";
  return trimmed.length > 0
    ? `${sign}${wholeFormatted}${decimalSep}${trimmed}`
    : `${sign}${wholeFormatted}`;
}

export function formatBpsPercent(bps: number, lang: AppLang = "en"): string {
  const pct = bps / 100;
  if (Number.isInteger(pct)) return `${pct}%`;
  const formatted = pct.toFixed(2);
  return lang === "en" ? `${formatted}%` : `${formatted.replace(".", ",")}%`;
}

export function formatDuration(seconds: number, lang: AppLang = "en"): string {
  if (seconds <= 0) return "0 s";
  if (seconds < 60) return `${seconds} s`;
  const mins = Math.floor(seconds / 60);
  const remSecs = seconds % 60;
  if (mins < 60) {
    return remSecs === 0 ? `${mins} min` : `${mins} min ${remSecs} s`;
  }
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hours < 24) {
    return remMins === 0 ? `${hours} h` : `${hours} h ${remMins} min`;
  }
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  const dayWord =
    lang === "en" ? (days === 1 ? "day" : "days") : days === 1 ? "día" : "días";
  return remHours === 0 ? `${days} ${dayWord}` : `${days} d ${remHours} h`;
}

/**
 * División exacta según P6:
 * - fee = floor(monto * fee_bps / 10000)
 * - neto = monto - fee
 * - operador = floor(neto * (10000 - split_dev_bps) / 10000)
 * - dev = neto - operador (el resto de redondeo va al dev)
 */
export function calculatePaymentSplit(
  gross: bigint,
  platformFeeBps: number,
  splitDevBps: number
): PaymentSplit {
  const fee = (gross * BigInt(platformFeeBps)) / 10_000n;
  const net = gross - fee;
  const operator = (net * BigInt(10_000 - splitDevBps)) / 10_000n;
  const dev = net - operator;
  return { gross, fee, net, dev, operator };
}

/**
 * Cierre perezoso de períodos vencidos hasta `nowSec`, replicando P9 del program.
 */
export function projectDealState(
  deal: Deal,
  nowSec: number
): ProjectedDealState {
  if (deal.status !== "Active" || deal.acceptedAt === null) {
    return {
      closedPeriods: deal.closedPeriods,
      currentPeriodIndex: deal.closedPeriods,
      currentPeriodRevenue: deal.currentPeriodRevenue,
      streak: deal.streak,
      streakRevenue: deal.streakRevenue,
      buyoutUnlocked: deal.buyoutUnlocked,
      monthlyRevenue: deal.monthlyRevenue,
      periodEndsAt: null,
      secondsLeftInPeriod: 0,
      canRevert: false,
      revertAt: null,
      secondsUntilRevert: 0,
    };
  }

  const elapsed = Math.max(0, nowSec - deal.acceptedAt);
  const targetPeriod = Math.floor(elapsed / deal.periodSecs);

  let closed = deal.closedPeriods;
  let curRev = deal.currentPeriodRevenue;
  let streak = deal.streak;
  let streakRev = deal.streakRevenue;
  let unlocked = deal.buyoutUnlocked;
  let monthlyRev = deal.monthlyRevenue;

  while (closed < targetPeriod) {
    const met = curRev > 0n && curRev >= deal.threshold;
    if (met) {
      streak += 1;
      streakRev += curRev;
      if (!unlocked && streak >= deal.requiredStreak) {
        unlocked = true;
        monthlyRev = streakRev / BigInt(deal.requiredStreak);
      }
    } else {
      streak = 0;
      streakRev = 0n;
    }
    curRev = 0n;
    closed += 1;
  }

  const periodEndsAt = deal.acceptedAt + (targetPeriod + 1) * deal.periodSecs;
  const secondsLeftInPeriod = Math.max(0, periodEndsAt - nowSec);

  const inactivityRef = deal.lastPaymentAt ?? deal.acceptedAt;
  const revertAt = inactivityRef + deal.inactivitySecs;
  // Con la compra habilitada el operador se comprometió a comprar: no se puede revertir.
  const canRevert = nowSec >= revertAt && !unlocked;
  const secondsUntilRevert = Math.max(0, revertAt - nowSec);

  return {
    closedPeriods: closed,
    currentPeriodIndex: targetPeriod,
    currentPeriodRevenue: curRev,
    streak,
    streakRevenue: streakRev,
    buyoutUnlocked: unlocked,
    monthlyRevenue: monthlyRev,
    periodEndsAt,
    secondsLeftInPeriod,
    canRevert,
    revertAt,
    secondsUntilRevert,
  };
}

/**
 * Calcula el precio de compra y su comisión según la fórmula del acuerdo (P6, P10, P11, CA4b).
 */
export function calculateBuyout(
  deal: Deal,
  projectedMonthlyRevenue: bigint | null
): BuyoutCalculation {
  const formula = deal.priceFormula;
  let price: bigint;

  if (formula.kind === "fixed") {
    price = formula.amount;
  } else if (formula.kind === "multiple") {
    if (projectedMonthlyRevenue === null) {
      return {
        ok: false,
        error:
          "El precio por múltiplo se calcula cuando la racha habilita la compra.",
      };
    }
    price = projectedMonthlyRevenue * BigInt(formula.multiplier);
  } else {
    if (projectedMonthlyRevenue === null) {
      return {
        ok: false,
        error:
          "El precio por niveles se calcula cuando la racha habilita la compra.",
      };
    }
    const matched =
      [...formula.tiers]
        .reverse()
        .find((tier) => projectedMonthlyRevenue >= tier.min) ??
      formula.tiers[0];
    if (!matched) {
      return { ok: false, error: "La fórmula por niveles no tiene tramos." };
    }
    price = matched.price;
  }

  const paid = deal.buyoutPaid > price ? price : deal.buyoutPaid;
  const remaining = price - paid;
  const fee = (remaining * BigInt(deal.platformFeeBps)) / 10_000n;
  const devReceives = remaining - fee;
  return {
    ok: true,
    breakdown: { price: remaining, totalPrice: price, paid, fee, devReceives },
    monthlyRevenueUsed: projectedMonthlyRevenue,
  };
}

export function validatePriceFormula(formula: PriceFormula): string | null {
  if (formula.kind === "fixed") {
    if (formula.amount <= 0n) {
      return "El precio fijo debe ser mayor a 0 USDC.";
    }
    return null;
  }

  if (formula.kind === "multiple") {
    if (!Number.isInteger(formula.multiplier) || formula.multiplier < 1) {
      return "El multiplicador debe ser un número entero mayor o igual a 1.";
    }
    return null;
  }

  if (formula.tiers.length === 0 || formula.tiers.length > 5) {
    return "La tabla por niveles debe tener entre 1 y 5 tramos.";
  }

  for (let i = 0; i < formula.tiers.length; i += 1) {
    const tier = formula.tiers[i];
    if (tier.min < 0n || tier.min >= tier.max) {
      return `Tramo ${i + 1}: el mínimo debe ser menor al máximo.`;
    }
    if (tier.price <= 0n) {
      return `Tramo ${i + 1}: el precio de compra debe ser mayor a 0 USDC.`;
    }
    if (i > 0 && formula.tiers[i - 1].max > tier.min) {
      return `Tramo ${i + 1}: los tramos deben ir ordenados y sin superponerse (máximo del anterior <= mínimo del siguiente).`;
    }
  }

  return null;
}

export function validateNegotiableTerms(terms: NegotiableTerms): string | null {
  if (terms.splitDevBps < 0 || terms.splitDevBps > 10_000) {
    return "El reparto para el dev debe estar entre 0% y 100%.";
  }
  if (terms.threshold <= 0n) {
    return "La meta por período debe ser mayor a 0 USDC.";
  }
  if (!Number.isInteger(terms.requiredStreak) || terms.requiredStreak < 1) {
    return "La cantidad de períodos seguidos debe ser al menos 1.";
  }
  if (!Number.isInteger(terms.periodSecs) || terms.periodSecs <= 0) {
    return "La duración del período debe ser mayor a 0 segundos.";
  }
  if (!Number.isInteger(terms.inactivitySecs) || terms.inactivitySecs <= 0) {
    return "El plazo máximo sin ventas debe ser mayor a 0 segundos.";
  }
  return validatePriceFormula(terms.priceFormula);
}

export function arePriceFormulasEqual(
  a: PriceFormula,
  b: PriceFormula
): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === "fixed" && b.kind === "fixed") {
    return a.amount === b.amount;
  }
  if (a.kind === "multiple" && b.kind === "multiple") {
    return a.multiplier === b.multiplier;
  }
  if (a.kind === "tiers" && b.kind === "tiers") {
    if (a.tiers.length !== b.tiers.length) return false;
    return a.tiers.every(
      (t, i) =>
        t.min === b.tiers[i].min &&
        t.max === b.tiers[i].max &&
        t.price === b.tiers[i].price
    );
  }
  return false;
}

export function statusLabel(status: DealStatus, lang: AppLang = "en"): string {
  if (lang === "en") {
    switch (status) {
      case "Open":
        return "Open";
      case "Active":
        return "Active";
      case "Bought":
        return "Bought";
      case "Reverted":
        return "Reverted";
    }
  }
  switch (status) {
    case "Open":
      return "Abierto";
    case "Active":
      return "Activo";
    case "Bought":
      return "Comprado";
    case "Reverted":
      return "Revertido";
  }
}

export function formulaLabel(
  formula: PriceFormula,
  lang: AppLang = "en"
): string {
  if (lang === "en") {
    switch (formula.kind) {
      case "fixed":
        return `Fixed (${formatUsdc(formula.amount, { lang })} USDC)`;
      case "tiers":
        return `Tiered (${formula.tiers.length} ${
          formula.tiers.length === 1 ? "tier" : "tiers"
        })`;
      case "multiple":
        return `Multiple (x${formula.multiplier} monthly rev)`;
    }
  }
  switch (formula.kind) {
    case "fixed":
      return `Fijo (${formatUsdc(formula.amount, { lang })} USDC)`;
    case "tiers":
      return `Por niveles (${formula.tiers.length} ${
        formula.tiers.length === 1 ? "tramo" : "tramos"
      })`;
    case "multiple":
      return `Múltiplo (x${formula.multiplier} ingreso mensual)`;
  }
}
