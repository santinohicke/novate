import {
  USDC_DECIMALS,
  USDC_UNIT,
  type BuyoutCalculation,
  type Deal,
  type DealStatus,
  type PaymentSplit,
  type PriceFormula,
  type ProjectedDealState,
} from "./types";

export function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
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
  options?: { minDecimals?: number; maxDecimals?: number }
): string {
  const minDecimals = options?.minDecimals ?? 2;
  const maxDecimals = options?.maxDecimals ?? 6;
  const negative = units < 0n;
  const abs = negative ? -units : units;

  const whole = abs / USDC_UNIT;
  const frac = abs % USDC_UNIT;

  const fracStr = frac.toString().padStart(USDC_DECIMALS, "0");
  // Recorta ceros a la derecha respetando minDecimals
  let trimmed = fracStr.replace(/0+$/, "");
  if (trimmed.length > maxDecimals) {
    trimmed = trimmed.slice(0, maxDecimals);
  }
  if (trimmed.length < minDecimals) {
    trimmed = trimmed.padEnd(minDecimals, "0");
  }

  const wholeFormatted = whole
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");

  const sign = negative ? "-" : "";
  return trimmed.length > 0
    ? `${sign}${wholeFormatted},${trimmed}`
    : `${sign}${wholeFormatted}`;
}

export function formatBpsPercent(bps: number): string {
  const pct = bps / 100;
  return Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(2).replace(".", ",")}%`;
}

export function formatDuration(seconds: number): string {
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
  return remHours === 0 ? `${days} días` : `${days} d ${remHours} h`;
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
export function projectDealState(deal: Deal, nowSec: number): ProjectedDealState {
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
    // Igual que el program: el tramo con el mayor min <= ingreso; si no hay, el primero.
    const matched =
      [...formula.tiers].reverse().find((tier) => projectedMonthlyRevenue >= tier.min) ??
      formula.tiers[0];
    if (!matched) {
      return { ok: false, error: "La fórmula por niveles no tiene tramos." };
    }
    price = matched.price;
  }

  // Compra forzosa: la parte del operador de cada cobro ya pagó una parte del precio.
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

export function statusLabel(status: DealStatus): string {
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

export function formulaLabel(formula: PriceFormula): string {
  switch (formula.kind) {
    case "fixed":
      return `Fijo (${formatUsdc(formula.amount)} USDC)`;
    case "tiers":
      return `Por niveles (${formula.tiers.length} ${
        formula.tiers.length === 1 ? "tramo" : "tramos"
      })`;
    case "multiple":
      return `Múltiplo (x${formula.multiplier} ingreso mensual)`;
  }
}
