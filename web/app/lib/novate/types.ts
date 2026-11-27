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
    label: "Dev (creador del producto)",
    address: "Devaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa1",
  },
  {
    id: "demo-operator",
    role: "Operador",
    label: "Operador (growth / ventas)",
    address: "Oper1111111111111111111111111111111111111112",
  },
  {
    id: "demo-payer",
    role: "Cliente",
    label: "Cliente final (pagador USDC)",
    address: "Payer111111111111111111111111111111111111113",
  },
] as const;

export type DealStatus = "Open" | "Active" | "Bought" | "Reverted";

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

export type Deal = {
  id: string;
  dealId: bigint;
  productName: string;
  productUrl: string;
  dev: string;
  operator: string | null;
  treasury: string;
  mint: string;
  status: DealStatus;
  platformFeeBps: number;
  splitDevBps: number;
  threshold: bigint;
  requiredStreak: number;
  periodSecs: number;
  inactivitySecs: number;
  priceFormula: PriceFormula;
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

export type CreateDealInput = {
  productName: string;
  productUrl: string;
  mint: string;
  splitDevBps: number;
  threshold: bigint;
  requiredStreak: number;
  periodSecs: number;
  inactivitySecs: number;
  priceFormula: PriceFormula;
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
  acceptDeal(
    id: string,
    operatorAddress: string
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
}
