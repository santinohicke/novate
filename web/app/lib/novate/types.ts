import { NOVATE_PROGRAM_ADDRESS } from "../../generated/novate/programs";

export const USDC_DECIMALS = 6;
export const USDC_UNIT = 1_000_000n;

/** Modo simulación local (solo activo cuando NEXT_PUBLIC_NOVATE_MOCK=1). */
export const IS_MOCK_MODE = process.env.NEXT_PUBLIC_NOVATE_MOCK === "1";

/** Program ID desplegado en localnet y devnet. */
export const NOVATE_PROGRAM_ID = NOVATE_PROGRAM_ADDRESS;

/** Comisión fija de la plataforma en puntos básicos (300 = 3%). */
export const DEFAULT_PLATFORM_FEE_BPS = 300;

/** Wallet treasury fija del program para la hackathon (P3 / P5). */
export const PLATFORM_TREASURY =
  "Hb1CnZXcmijNohCdwP5QcJQaPxf5RN6Dzpcek5sYRm8S";

/** Mint de USDC de prueba tomado de NEXT_PUBLIC_USDC_MINT (fallback devnet). */
export const DEFAULT_USDC_MINT =
  process.env.NEXT_PUBLIC_USDC_MINT?.trim() ||
  "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";

/** Wallets de demostración usadas únicamente cuando NEXT_PUBLIC_NOVATE_MOCK=1. */
export const DEMO_WALLETS = [
  {
    id: "demo-dev",
    role: "Dev",
    label: "Dev (product creator)",
    address: "Devaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa1",
  },
  {
    id: "demo-operator",
    role: "Operator",
    label: "Operator (growth / sales)",
    address: "Oper1111111111111111111111111111111111111112",
  },
  {
    id: "demo-payer",
    role: "Customer",
    label: "End customer (USDC payer)",
    address: "Payer111111111111111111111111111111111111113",
  },
] as const;

export type DealStatus = "Open" | "Active" | "Bought" | "Reverted";

export type DealCategory = 0 | 1 | 2 | 3 | 4 | 5;

export const DEAL_CATEGORIES: ReadonlyArray<{
  value: DealCategory;
  labelEn: string;
  labelEs: string;
}> = [
  { value: 0, labelEn: "Web / SaaS", labelEs: "Web / SaaS" },
  { value: 1, labelEn: "Mobile App", labelEs: "App móvil" },
  { value: 2, labelEn: "Extension", labelEs: "Extensión" },
  { value: 3, labelEn: "Bot", labelEs: "Bot" },
  { value: 4, labelEn: "API", labelEs: "API" },
  { value: 5, labelEn: "Other", labelEs: "Otro" },
];

export type LastOfferBy = "Dev" | "Operator";

export type PriceTier = {
  min: bigint;
  max: bigint;
  price: bigint;
};

export type PriceFormula =
  | { kind: "fixed"; amount: bigint }
  | { kind: "tiers"; tiers: PriceTier[] }
  | { kind: "multiple"; multiplier: number };

export type DealEventType =
  | "created"
  | "terms_updated"
  | "accepted"
  | "paid"
  | "bought"
  | "reverted";

export type DealEvent = {
  id: string;
  timestamp: number;
  type: DealEventType;
  actor: string;
  amount?: bigint;
  fee?: bigint;
  devShare?: bigint;
  operatorShare?: bigint;
  signature: string;
  note?: string;
};

export type NegotiableTerms = {
  splitDevBps: number;
  threshold: bigint;
  requiredStreak: number;
  periodSecs: number;
  inactivitySecs: number;
  priceFormula: PriceFormula;
};

export type Deal = NegotiableTerms & {
  id: string;
  dealId: bigint;
  productName: string;
  productUrl: string;
  description: string;
  category: DealCategory;
  imageUrl: string;
  termsVersion: number;
  dev: string;
  operator: string | null;
  treasury: string;
  mint: string;
  status: DealStatus;
  platformFeeBps: number;
  createdAt: number;
  acceptedAt: number | null;
  lastPaymentAt: number | null;
  closedPeriods: number;
  currentPeriodRevenue: bigint;
  streak: number;
  streakRevenue: bigint;
  buyoutUnlocked: boolean;
  monthlyRevenue: bigint | null;
  /** Parte del precio ya pagada al dev con la compra forzosa. */
  buyoutPaid: bigint;
  totalPaid: bigint;
  totalPlatform: bigint;
  totalDev: bigint;
  totalOperator: bigint;
  boughtPrice: bigint | null;
  events: DealEvent[];
};

export type Negotiation = NegotiableTerms & {
  id: string;
  dealId: string;
  dealNumericId: bigint;
  dev: string;
  operator: string;
  lastOfferBy: LastOfferBy;
  createdAt: number;
  updatedAt: number;
};

export type CreateDealInput = NegotiableTerms & {
  productName: string;
  productUrl: string;
  description: string;
  category: DealCategory;
  imageUrl: string;
  mint: string;
};

export type UpdateTermsInput = NegotiableTerms & {
  description?: string;
  category?: DealCategory;
  imageUrl?: string;
};

export type PaymentSplit = {
  gross: bigint;
  fee: bigint;
  net: bigint;
  dev: bigint;
  operator: bigint;
};

export type BuyoutBreakdown = {
  /** Lo que paga el operador ahora (lo que falta del precio). */
  price: bigint;
  /** Precio total pactado. */
  totalPrice: bigint;
  /** Ya pagado con la compra forzosa. */
  paid: bigint;
  fee: bigint;
  devReceives: bigint;
};

export type BuyoutCalculation =
  | { ok: true; breakdown: BuyoutBreakdown; monthlyRevenueUsed: bigint | null }
  | { ok: false; error: string };

export type ProjectedDealState = {
  closedPeriods: number;
  currentPeriodIndex: number;
  currentPeriodRevenue: bigint;
  streak: number;
  streakRevenue: bigint;
  buyoutUnlocked: boolean;
  monthlyRevenue: bigint | null;
  periodEndsAt: number | null;
  secondsLeftInPeriod: number;
  canRevert: boolean;
  revertAt: number | null;
  secondsUntilRevert: number;
};

export interface NovateClient {
  listDeals(): Promise<Deal[]>;
  getDeal(id: string): Promise<Deal | null>;
  createDeal(
    input: CreateDealInput,
    devAddress: string
  ): Promise<{ deal: Deal; signature: string }>;
  updateTerms(
    id: string,
    input: UpdateTermsInput,
    devAddress: string
  ): Promise<{ deal: Deal; signature: string }>;
  closeDeal(id: string, devAddress: string): Promise<{ signature: string }>;
  acceptDeal(
    id: string,
    operatorAddress: string,
    expectedVersion: number
  ): Promise<{ deal: Deal; signature: string }>;
  payDeal(
    id: string,
    payerAddress: string,
    amount: bigint
  ): Promise<{ deal: Deal; signature: string; split: PaymentSplit }>;
  buyoutDeal(
    id: string,
    operatorAddress: string
  ): Promise<{ deal: Deal; signature: string; buyout: BuyoutBreakdown }>;
  revertDeal(
    id: string,
    callerAddress: string
  ): Promise<{ deal: Deal; signature: string }>;
  listNegotiationsForWallet(walletAddress: string): Promise<Negotiation[]>;
  getNegotiation(
    dealId: string,
    operatorAddress: string
  ): Promise<Negotiation | null>;
  openNegotiation(
    dealId: string,
    terms: NegotiableTerms,
    operatorAddress: string
  ): Promise<{ negotiation: Negotiation; signature: string }>;
  counterOffer(
    negotiationId: string,
    terms: NegotiableTerms,
    callerAddress: string
  ): Promise<{ negotiation: Negotiation; signature: string }>;
  acceptNegotiation(
    negotiationId: string,
    callerAddress: string
  ): Promise<{ deal: Deal; signature: string }>;
  closeNegotiation(
    negotiationId: string,
    callerAddress: string
  ): Promise<{ signature: string }>;
}
