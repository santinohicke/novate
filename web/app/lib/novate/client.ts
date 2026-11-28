import {
  calculateBuyout,
  calculatePaymentSplit,
  isValidCategory,
  projectDealState,
  utf8ByteLength,
  validateNegotiableTerms,
} from "./math";
import { createSeedDeals, createSeedNegotiations } from "./mock-data";
import {
  DEFAULT_PLATFORM_FEE_BPS,
  DEFAULT_USDC_MINT,
  PLATFORM_TREASURY,
  type BuyoutBreakdown,
  type CreateDealInput,
  type Deal,
  type NegotiableTerms,
  type Negotiation,
  type NovateClient,
  type PaymentSplit,
  type PriceFormula,
  type UpdateTermsInput,
} from "./types";

const STORAGE_KEY = "novate:mock-deals:v2";
const NEG_STORAGE_KEY = "novate:mock-negotiations:v1";

type SerializedFormula =
  | { kind: "fixed"; amount: string }
  | {
      kind: "tiers";
      tiers: { min: string; max: string; price: string }[];
    }
  | { kind: "multiple"; multiplier: number };

function serializeFormula(formula: PriceFormula): SerializedFormula {
  if (formula.kind === "fixed") {
    return { kind: "fixed", amount: formula.amount.toString() };
  }
  if (formula.kind === "tiers") {
    return {
      kind: "tiers",
      tiers: formula.tiers.map((t) => ({
        min: t.min.toString(),
        max: t.max.toString(),
        price: t.price.toString(),
      })),
    };
  }
  return formula;
}

function deserializeFormula(raw: SerializedFormula): PriceFormula {
  if (raw.kind === "fixed") {
    return { kind: "fixed", amount: BigInt(raw.amount) };
  }
  if (raw.kind === "tiers") {
    return {
      kind: "tiers",
      tiers: raw.tiers.map((t) => ({
        min: BigInt(t.min),
        max: BigInt(t.max),
        price: BigInt(t.price),
      })),
    };
  }
  return raw;
}

type SerializedDeal = Omit<
  Deal,
  | "dealId"
  | "threshold"
  | "currentPeriodRevenue"
  | "streakRevenue"
  | "monthlyRevenue"
  | "totalPaid"
  | "totalPlatform"
  | "totalDev"
  | "totalOperator"
  | "boughtPrice"
  | "buyoutPaid"
  | "priceFormula"
  | "events"
> & {
  dealId: string;
  threshold: string;
  currentPeriodRevenue: string;
  streakRevenue: string;
  monthlyRevenue: string | null;
  totalPaid: string;
  totalPlatform: string;
  totalDev: string;
  totalOperator: string;
  boughtPrice: string | null;
  buyoutPaid: string;
  priceFormula: SerializedFormula;
  events: Array<{
    id: string;
    timestamp: number;
    type: Deal["events"][number]["type"];
    actor: string;
    amount?: string;
    fee?: string;
    devShare?: string;
    operatorShare?: string;
    signature: string;
    note?: string;
  }>;
};

type SerializedNegotiation = Omit<
  Negotiation,
  "dealNumericId" | "threshold" | "priceFormula"
> & {
  dealNumericId: string;
  threshold: string;
  priceFormula: SerializedFormula;
};

function serializeDeal(deal: Deal): SerializedDeal {
  return {
    ...deal,
    dealId: deal.dealId.toString(),
    threshold: deal.threshold.toString(),
    currentPeriodRevenue: deal.currentPeriodRevenue.toString(),
    streakRevenue: deal.streakRevenue.toString(),
    monthlyRevenue: deal.monthlyRevenue?.toString() ?? null,
    totalPaid: deal.totalPaid.toString(),
    totalPlatform: deal.totalPlatform.toString(),
    totalDev: deal.totalDev.toString(),
    totalOperator: deal.totalOperator.toString(),
    boughtPrice: deal.boughtPrice?.toString() ?? null,
    buyoutPaid: deal.buyoutPaid.toString(),
    priceFormula: serializeFormula(deal.priceFormula),
    events: deal.events.map((ev) => ({
      ...ev,
      amount: ev.amount?.toString(),
      fee: ev.fee?.toString(),
      devShare: ev.devShare?.toString(),
      operatorShare: ev.operatorShare?.toString(),
    })),
  };
}

function deserializeDeal(raw: SerializedDeal): Deal {
  return {
    ...raw,
    description: raw.description ?? "",
    category: isValidCategory(raw.category) ? raw.category : 5,
    imageUrl: raw.imageUrl ?? "",
    termsVersion: Number.isInteger(raw.termsVersion) ? raw.termsVersion : 1,
    dealId: BigInt(raw.dealId),
    threshold: BigInt(raw.threshold),
    currentPeriodRevenue: BigInt(raw.currentPeriodRevenue),
    streakRevenue: BigInt(raw.streakRevenue),
    monthlyRevenue:
      raw.monthlyRevenue !== null ? BigInt(raw.monthlyRevenue) : null,
    totalPaid: BigInt(raw.totalPaid),
    totalPlatform: BigInt(raw.totalPlatform),
    totalDev: BigInt(raw.totalDev),
    totalOperator: BigInt(raw.totalOperator),
    boughtPrice: raw.boughtPrice !== null ? BigInt(raw.boughtPrice) : null,
    buyoutPaid: BigInt(raw.buyoutPaid ?? "0"),
    priceFormula: deserializeFormula(raw.priceFormula),
    events: raw.events.map((ev) => ({
      ...ev,
      amount: ev.amount !== undefined ? BigInt(ev.amount) : undefined,
      fee: ev.fee !== undefined ? BigInt(ev.fee) : undefined,
      devShare: ev.devShare !== undefined ? BigInt(ev.devShare) : undefined,
      operatorShare:
        ev.operatorShare !== undefined ? BigInt(ev.operatorShare) : undefined,
    })),
  };
}

function serializeNegotiation(neg: Negotiation): SerializedNegotiation {
  return {
    ...neg,
    dealNumericId: neg.dealNumericId.toString(),
    threshold: neg.threshold.toString(),
    priceFormula: serializeFormula(neg.priceFormula),
  };
}

function deserializeNegotiation(raw: SerializedNegotiation): Negotiation {
  return {
    ...raw,
    dealNumericId: BigInt(raw.dealNumericId),
    threshold: BigInt(raw.threshold),
    priceFormula: deserializeFormula(raw.priceFormula),
  };
}

const listeners = new Set<() => void>();
const negListeners = new Set<() => void>();
let cachedDeals: Deal[] | null = null;
let cachedNegotiations: Negotiation[] | null = null;

function notify() {
  listeners.forEach((cb) => cb());
}

function notifyNegotiations() {
  negListeners.forEach((cb) => cb());
}

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

function fakeSignature(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `sim${prefix}${ts}${rand}`;
}

function readStore(): Deal[] {
  if (typeof window === "undefined") {
    return createSeedDeals(Math.floor(Date.now() / 1000));
  }
  if (cachedDeals) return cachedDeals;

  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as SerializedDeal[];
      cachedDeals = parsed.map(deserializeDeal);
      return cachedDeals;
    } catch {
      // Regeneramos semilla limpia si el almacenamiento local quedó corrupto.
    }
  }

  const seeded = createSeedDeals(nowSeconds());
  writeStore(seeded);
  return seeded;
}

function writeStore(deals: Deal[]) {
  cachedDeals = deals;
  if (typeof window !== "undefined") {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(deals.map(serializeDeal))
    );
  }
  notify();
}

function readNegStore(): Negotiation[] {
  if (typeof window === "undefined") {
    return createSeedNegotiations(Math.floor(Date.now() / 1000));
  }
  if (cachedNegotiations) return cachedNegotiations;

  const raw = window.localStorage.getItem(NEG_STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as SerializedNegotiation[];
      cachedNegotiations = parsed.map(deserializeNegotiation);
      return cachedNegotiations;
    } catch {
      // Regeneramos semilla limpia si quedó corrupto.
    }
  }

  const seeded = createSeedNegotiations(nowSeconds());
  writeNegStore(seeded);
  return seeded;
}

function writeNegStore(negotiations: Negotiation[]) {
  cachedNegotiations = negotiations;
  if (typeof window !== "undefined") {
    window.localStorage.setItem(
      NEG_STORAGE_KEY,
      JSON.stringify(negotiations.map(serializeNegotiation))
    );
  }
  notifyNegotiations();
}

export function subscribeDeals(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getDealsSnapshot(): Deal[] {
  return readStore();
}

export function subscribeNegotiations(listener: () => void): () => void {
  negListeners.add(listener);
  return () => negListeners.delete(listener);
}

export function getNegotiationsSnapshot(): Negotiation[] {
  return readNegStore();
}

export function resetMockDeals(): Deal[] {
  const now = nowSeconds();
  const seeded = createSeedDeals(now);
  const seededNegs = createSeedNegotiations(now);
  writeStore(seeded);
  writeNegStore(seededNegs);
  return seeded;
}

function applyLazyClose(deal: Deal, nowSec: number): Deal {
  const projected = projectDealState(deal, nowSec);
  return {
    ...deal,
    closedPeriods: projected.closedPeriods,
    currentPeriodRevenue: projected.currentPeriodRevenue,
    streak: projected.streak,
    streakRevenue: projected.streakRevenue,
    buyoutUnlocked: projected.buyoutUnlocked,
    monthlyRevenue: projected.monthlyRevenue,
  };
}

function validateMetadataFields(fields: {
  description: string;
  category: number;
  imageUrl: string;
}) {
  if (utf8ByteLength(fields.description) > 200) {
    throw new Error("DescriptionTooLong: La descripción supera los 200 bytes.");
  }
  if (!isValidCategory(fields.category)) {
    throw new Error("InvalidCategory: Categoría inválida.");
  }
  if (utf8ByteLength(fields.imageUrl) > 200) {
    throw new Error(
      "ImageUrlTooLong: El link de la imagen supera los 200 bytes."
    );
  }
}

export const novateMockClient: NovateClient = {
  async listDeals() {
    return [...readStore()].sort((a, b) => b.createdAt - a.createdAt);
  },

  async getDeal(id: string) {
    return readStore().find((d) => d.id === id) ?? null;
  },

  async createDeal(input: CreateDealInput, devAddress: string) {
    const name = input.productName.trim();
    const url = input.productUrl.trim();
    const description = input.description.trim();
    const imageUrl = input.imageUrl.trim();

    if (!name || utf8ByteLength(name) > 32) {
      throw new Error(
        "El nombre del producto es obligatorio y debe tener hasta 32 bytes."
      );
    }
    if (!url || utf8ByteLength(url) > 128) {
      throw new Error(
        "El link del producto es obligatorio y debe tener hasta 128 bytes."
      );
    }
    validateMetadataFields({
      description,
      category: input.category,
      imageUrl,
    });
    const termsErr = validateNegotiableTerms(input);
    if (termsErr) {
      throw new Error(termsErr);
    }

    const nowSec = nowSeconds();
    const deals = readStore();
    const nextDealNum =
      deals.reduce((max, d) => (d.dealId > max ? d.dealId : max), 100n) + 1n;
    const signature = fakeSignature("Create");
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 24);

    const newDeal: Deal = {
      id: `deal-${nextDealNum.toString()}-${slug || "producto"}`,
      dealId: nextDealNum,
      productName: name,
      productUrl: url,
      description,
      category: input.category,
      imageUrl,
      termsVersion: 1,
      dev: devAddress,
      operator: null,
      treasury: PLATFORM_TREASURY,
      mint: input.mint.trim() || DEFAULT_USDC_MINT,
      status: "Open",
      platformFeeBps: DEFAULT_PLATFORM_FEE_BPS,
      splitDevBps: input.splitDevBps,
      threshold: input.threshold,
      requiredStreak: input.requiredStreak,
      periodSecs: input.periodSecs,
      inactivitySecs: input.inactivitySecs,
      priceFormula: input.priceFormula,
      createdAt: nowSec,
      acceptedAt: null,
      lastPaymentAt: null,
      closedPeriods: 0,
      currentPeriodRevenue: 0n,
      streak: 0,
      streakRevenue: 0n,
      buyoutUnlocked: false,
      monthlyRevenue: null,
      totalPaid: 0n,
      totalPlatform: 0n,
      totalDev: 0n,
      totalOperator: 0n,
      boughtPrice: null,
      buyoutPaid: 0n,
      events: [
        {
          id: `ev-${nextDealNum.toString()}-1`,
          timestamp: nowSec,
          type: "created",
          actor: devAddress,
          signature,
          note: "Project published",
        },
      ],
    };

    writeStore([newDeal, ...deals]);
    return { deal: newDeal, signature };
  },

  async updateTerms(id: string, input: UpdateTermsInput, devAddress: string) {
    const deals = readStore();
    const target = deals.find((d) => d.id === id);
    if (!target) {
      throw new Error("No se encontró el acuerdo.");
    }
    if (target.dev !== devAddress) {
      throw new Error(
        "NotAParty: Solo el dev dueño puede editar la publicación."
      );
    }
    if (target.status !== "Open") {
      throw new Error("DealNotOpen: Solo se puede editar un acuerdo Abierto.");
    }

    const description =
      input.description !== undefined
        ? input.description.trim()
        : target.description;
    const category =
      input.category !== undefined ? input.category : target.category;
    const imageUrl =
      input.imageUrl !== undefined ? input.imageUrl.trim() : target.imageUrl;

    validateMetadataFields({ description, category, imageUrl });
    const termsErr = validateNegotiableTerms(input);
    if (termsErr) {
      throw new Error(termsErr);
    }

    const nowSec = nowSeconds();
    const signature = fakeSignature("UpdateTerms");
    const nextVersion = target.termsVersion + 1;
    const updated: Deal = {
      ...target,
      description,
      category,
      imageUrl,
      splitDevBps: input.splitDevBps,
      threshold: input.threshold,
      requiredStreak: input.requiredStreak,
      periodSecs: input.periodSecs,
      inactivitySecs: input.inactivitySecs,
      priceFormula: input.priceFormula,
      termsVersion: nextVersion,
      events: [
        ...target.events,
        {
          id: `ev-${target.dealId.toString()}-${target.events.length + 1}`,
          timestamp: nowSec,
          type: "terms_updated",
          actor: devAddress,
          signature,
          note: `Terms updated to v${nextVersion}`,
        },
      ],
    };

    writeStore(deals.map((d) => (d.id === id ? updated : d)));
    return { deal: updated, signature };
  },

  async closeDeal(id: string, devAddress: string) {
    const deals = readStore();
    const target = deals.find((d) => d.id === id);
    if (!target) {
      throw new Error("No se encontró el acuerdo.");
    }
    if (target.dev !== devAddress) {
      throw new Error("NotAParty: Solo el dev puede despublicar este acuerdo.");
    }
    if (target.status !== "Open") {
      throw new Error(
        "DealNotOpen: Solo se puede despublicar un acuerdo Abierto."
      );
    }

    const signature = fakeSignature("CloseDeal");
    writeStore(deals.filter((d) => d.id !== id));
    return { signature };
  },

  async acceptDeal(
    id: string,
    operatorAddress: string,
    expectedVersion: number
  ) {
    const deals = readStore();
    const target = deals.find((d) => d.id === id);
    if (!target) {
      throw new Error("No se encontró el acuerdo.");
    }
    if (target.status !== "Open") {
      throw new Error(
        "DealNotOpen: Este acuerdo ya fue aceptado o cerrado y no admite un nuevo operador."
      );
    }
    if (target.dev === operatorAddress) {
      throw new Error(
        "SelfAccept: El operador tiene que ser una wallet distinta del dev."
      );
    }
    if (target.termsVersion !== expectedVersion) {
      throw new Error(
        "TermsChanged: El dev actualizó las condiciones mientras revisabas. Revisá la nueva versión antes de firmar."
      );
    }

    const nowSec = nowSeconds();
    const signature = fakeSignature("Accept");
    const updated: Deal = {
      ...target,
      operator: operatorAddress,
      status: "Active",
      acceptedAt: nowSec,
      lastPaymentAt: nowSec,
      events: [
        ...target.events,
        {
          id: `ev-${target.dealId.toString()}-${target.events.length + 1}`,
          timestamp: nowSec,
          type: "accepted",
          actor: operatorAddress,
          signature,
          note: `Signed published terms v${target.termsVersion}`,
        },
      ],
    };

    writeStore(deals.map((d) => (d.id === id ? updated : d)));
    return { deal: updated, signature };
  },

  async payDeal(id: string, payerAddress: string, amount: bigint) {
    const deals = readStore();
    const target = deals.find((d) => d.id === id);
    if (!target) {
      throw new Error("No se encontró el acuerdo.");
    }
    if (target.status !== "Active") {
      throw new Error(
        "Solo se puede cobrar en un acuerdo Activo (CA2 / CA4 / CA5)."
      );
    }
    if (amount <= 0n) {
      throw new Error("El monto a cobrar debe ser mayor a 0 USDC.");
    }

    const nowSec = nowSeconds();
    const afterLazyClose = applyLazyClose(target, nowSec);
    const split: PaymentSplit = calculatePaymentSplit(
      amount,
      afterLazyClose.platformFeeBps,
      afterLazyClose.splitDevBps
    );
    let forcedComplete = false;
    if (afterLazyClose.buyoutUnlocked) {
      const calc = calculateBuyout(
        afterLazyClose,
        afterLazyClose.monthlyRevenue
      );
      if (calc.ok) {
        const redirected =
          split.operator < calc.breakdown.price
            ? split.operator
            : calc.breakdown.price;
        split.operator -= redirected;
        split.dev += redirected;
        afterLazyClose.buyoutPaid += redirected;
        forcedComplete = redirected > 0n && redirected === calc.breakdown.price;
        if (forcedComplete)
          afterLazyClose.boughtPrice = calc.breakdown.totalPrice;
      }
    }
    const signature = fakeSignature("Pay");

    const updated: Deal = {
      ...afterLazyClose,
      status: forcedComplete ? "Bought" : afterLazyClose.status,
      lastPaymentAt: nowSec,
      currentPeriodRevenue: afterLazyClose.currentPeriodRevenue + amount,
      totalPaid: afterLazyClose.totalPaid + amount,
      totalPlatform: afterLazyClose.totalPlatform + split.fee,
      totalDev: afterLazyClose.totalDev + split.dev,
      totalOperator: afterLazyClose.totalOperator + split.operator,
      events: [
        ...afterLazyClose.events,
        {
          id: `ev-${afterLazyClose.dealId.toString()}-${afterLazyClose.events.length + 1}`,
          timestamp: nowSec,
          type: "paid",
          actor: payerAddress,
          amount: split.gross,
          fee: split.fee,
          devShare: split.dev,
          operatorShare: split.operator,
          signature,
        },
      ],
    };

    writeStore(deals.map((d) => (d.id === id ? updated : d)));
    return { deal: updated, signature, split };
  },

  async buyoutDeal(id: string, operatorAddress: string) {
    const deals = readStore();
    const target = deals.find((d) => d.id === id);
    if (!target) {
      throw new Error("No se encontró el acuerdo.");
    }
    if (target.status !== "Active") {
      throw new Error("El acuerdo debe estar Activo para ejecutar la compra.");
    }
    if (target.operator !== operatorAddress) {
      throw new Error(
        "Solo el operador titular de la licencia puede ejecutar la compra (CA4)."
      );
    }

    const nowSec = nowSeconds();
    const afterLazyClose = applyLazyClose(target, nowSec);
    if (!afterLazyClose.buyoutUnlocked) {
      throw new Error(
        `La compra aún no está habilitada (racha ${afterLazyClose.streak}/${afterLazyClose.requiredStreak}).`
      );
    }

    const calc = calculateBuyout(afterLazyClose, afterLazyClose.monthlyRevenue);
    if (!calc.ok) {
      throw new Error(calc.error);
    }

    const buyout: BuyoutBreakdown = calc.breakdown;
    const signature = fakeSignature("Buyout");
    const updated: Deal = {
      ...afterLazyClose,
      status: "Bought",
      boughtPrice: buyout.totalPrice,
      buyoutPaid: buyout.totalPrice,
      totalPlatform: afterLazyClose.totalPlatform + buyout.fee,
      totalDev: afterLazyClose.totalDev + buyout.devReceives,
      events: [
        ...afterLazyClose.events,
        {
          id: `ev-${afterLazyClose.dealId.toString()}-${afterLazyClose.events.length + 1}`,
          timestamp: nowSec,
          type: "bought",
          actor: operatorAddress,
          amount: buyout.price,
          fee: buyout.fee,
          devShare: buyout.devReceives,
          signature,
          note: "Buyout completed",
        },
      ],
    };

    writeStore(deals.map((d) => (d.id === id ? updated : d)));
    return { deal: updated, signature, buyout };
  },

  async revertDeal(id: string, callerAddress: string) {
    const deals = readStore();
    const target = deals.find((d) => d.id === id);
    if (!target) {
      throw new Error("No se encontró el acuerdo.");
    }
    if (target.status !== "Active") {
      throw new Error("Solo se puede revertir un acuerdo Activo.");
    }

    const nowSec = nowSeconds();
    const projected = projectDealState(target, nowSec);
    if (projected.buyoutUnlocked) {
      throw new Error(
        "La compra ya está habilitada: el acuerdo no se puede revertir."
      );
    }
    if (!projected.canRevert) {
      throw new Error(
        `Todavía no venció el plazo sin ventas (faltan ${projected.secondsUntilRevert} s).`
      );
    }

    const afterLazyClose = applyLazyClose(target, nowSec);
    const signature = fakeSignature("Revert");
    const updated: Deal = {
      ...afterLazyClose,
      status: "Reverted",
      events: [
        ...afterLazyClose.events,
        {
          id: `ev-${afterLazyClose.dealId.toString()}-${afterLazyClose.events.length + 1}`,
          timestamp: nowSec,
          type: "reverted",
          actor: callerAddress,
          signature,
          note: "Reverted due to inactivity",
        },
      ],
    };

    writeStore(deals.map((d) => (d.id === id ? updated : d)));
    return { deal: updated, signature };
  },

  async listNegotiationsForWallet(walletAddress: string) {
    return readNegStore()
      .filter((n) => n.dev === walletAddress || n.operator === walletAddress)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  },

  async getNegotiation(dealId: string, operatorAddress: string) {
    return (
      readNegStore().find(
        (n) => n.dealId === dealId && n.operator === operatorAddress
      ) ?? null
    );
  },

  async openNegotiation(
    dealId: string,
    terms: NegotiableTerms,
    operatorAddress: string
  ) {
    const deals = readStore();
    const target = deals.find((d) => d.id === dealId);
    if (!target) {
      throw new Error("DealNotOpen: No se encontró el acuerdo.");
    }
    if (target.status !== "Open") {
      throw new Error(
        "DealNotOpen: Solo se puede negociar un acuerdo Abierto."
      );
    }
    if (target.dev === operatorAddress) {
      throw new Error(
        "SelfAccept: El dev no puede abrir una negociación consigo mismo."
      );
    }

    const negs = readNegStore();
    const existing = negs.find(
      (n) => n.dealId === dealId && n.operator === operatorAddress
    );
    if (existing) {
      throw new Error(
        "Ya existe una negociación abierta tuya para este proyecto."
      );
    }

    const termsErr = validateNegotiableTerms(terms);
    if (termsErr) {
      throw new Error(termsErr);
    }

    const nowSec = nowSeconds();
    const neg: Negotiation = {
      id: `neg-${target.dealId.toString()}-${operatorAddress}`,
      dealId: target.id,
      dealNumericId: target.dealId,
      dev: target.dev,
      operator: operatorAddress,
      splitDevBps: terms.splitDevBps,
      threshold: terms.threshold,
      requiredStreak: terms.requiredStreak,
      periodSecs: terms.periodSecs,
      inactivitySecs: terms.inactivitySecs,
      priceFormula: terms.priceFormula,
      lastOfferBy: "Operator",
      createdAt: nowSec,
      updatedAt: nowSec,
    };

    writeNegStore([neg, ...negs]);
    return { negotiation: neg, signature: fakeSignature("OpenNeg") };
  },

  async counterOffer(
    negotiationId: string,
    terms: NegotiableTerms,
    callerAddress: string
  ) {
    const negs = readNegStore();
    const target = negs.find((n) => n.id === negotiationId);
    if (!target) {
      throw new Error("No se encontró la negociación.");
    }
    if (callerAddress !== target.dev && callerAddress !== target.operator) {
      throw new Error("NotAParty: No sos parte de esta negociación.");
    }

    const deals = readStore();
    const deal = deals.find((d) => d.id === target.dealId);
    if (!deal || deal.status !== "Open") {
      throw new Error("DealNotOpen: La publicación ya no está Abierta.");
    }

    const callerRole = callerAddress === target.dev ? "Dev" : "Operator";
    if (callerRole === target.lastOfferBy) {
      throw new Error(
        "NotYourTurn: Esperá la respuesta de la otra parte antes de ofertar de nuevo."
      );
    }

    const termsErr = validateNegotiableTerms(terms);
    if (termsErr) {
      throw new Error(termsErr);
    }

    const updated: Negotiation = {
      ...target,
      splitDevBps: terms.splitDevBps,
      threshold: terms.threshold,
      requiredStreak: terms.requiredStreak,
      periodSecs: terms.periodSecs,
      inactivitySecs: terms.inactivitySecs,
      priceFormula: terms.priceFormula,
      lastOfferBy: callerRole,
      updatedAt: nowSeconds(),
    };

    writeNegStore(negs.map((n) => (n.id === negotiationId ? updated : n)));
    return { negotiation: updated, signature: fakeSignature("Counter") };
  },

  async acceptNegotiation(negotiationId: string, callerAddress: string) {
    const negs = readNegStore();
    const target = negs.find((n) => n.id === negotiationId);
    if (!target) {
      throw new Error("No se encontró la negociación.");
    }
    if (callerAddress !== target.dev && callerAddress !== target.operator) {
      throw new Error("NotAParty: No sos parte de esta negociación.");
    }

    const callerRole = callerAddress === target.dev ? "Dev" : "Operator";
    if (callerRole === target.lastOfferBy) {
      throw new Error(
        "NotYourTurn: No podés aceptar tu propia oferta; esperá a la otra parte."
      );
    }

    const deals = readStore();
    const deal = deals.find((d) => d.id === target.dealId);
    if (!deal || deal.status !== "Open") {
      throw new Error(
        "DealNotOpen: El acuerdo ya no está Abierto. Cerrá la negociación."
      );
    }

    const nowSec = nowSeconds();
    const signature = fakeSignature("AcceptNeg");
    const updatedDeal: Deal = {
      ...deal,
      operator: target.operator,
      status: "Active",
      splitDevBps: target.splitDevBps,
      threshold: target.threshold,
      requiredStreak: target.requiredStreak,
      periodSecs: target.periodSecs,
      inactivitySecs: target.inactivitySecs,
      priceFormula: target.priceFormula,
      acceptedAt: nowSec,
      lastPaymentAt: nowSec,
      events: [
        ...deal.events,
        {
          id: `ev-${deal.dealId.toString()}-${deal.events.length + 1}`,
          timestamp: nowSec,
          type: "accepted",
          actor: callerAddress,
          signature,
          note: "Accepted via private negotiation",
        },
      ],
    };

    writeStore(deals.map((d) => (d.id === deal.id ? updatedDeal : d)));
    writeNegStore(negs.filter((n) => n.id !== negotiationId));
    return { deal: updatedDeal, signature };
  },

  async closeNegotiation(negotiationId: string, callerAddress: string) {
    const negs = readNegStore();
    const target = negs.find((n) => n.id === negotiationId);
    if (!target) {
      throw new Error("No se encontró la negociación.");
    }
    if (callerAddress !== target.dev && callerAddress !== target.operator) {
      throw new Error("NotAParty: No sos parte de esta negociación.");
    }

    writeNegStore(negs.filter((n) => n.id !== negotiationId));
    return { signature: fakeSignature("CloseNeg") };
  },
};
