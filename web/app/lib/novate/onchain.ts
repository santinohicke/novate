import {
  address,
  fetchEncodedAccount,
  fetchEncodedAccounts,
  getBase58Decoder,
  isAddress,
  parseBase64RpcAccount,
  type Account,
  type Address,
  type Base58EncodedBytes,
  type Instruction,
  type TransactionSigner,
} from "@solana/kit";
import {
  findAssociatedTokenPda,
  getCreateAssociatedTokenIdempotentInstruction,
  TOKEN_PROGRAM_ADDRESS,
} from "@solana-program/token";
import {
  DEAL_DISCRIMINATOR,
  NEGOTIATION_DISCRIMINATOR,
  decodeDeal,
  decodeNegotiation,
  fetchDeal,
  fetchMaybeDeal,
  fetchMaybeNegotiation,
  fetchNegotiation,
  type Deal as CodamaDeal,
  type Negotiation as CodamaNegotiation,
} from "../../generated/novate/accounts";
import {
  getAcceptDealInstruction,
  getAcceptNegotiationInstruction,
  getBuyoutInstruction,
  getCloseDealInstruction,
  getCloseNegotiationInstruction,
  getCounterOfferInstruction,
  getCreateDealInstructionAsync,
  getOpenNegotiationInstructionAsync,
  getPayInstruction,
  getRevertInstruction,
  getUpdateTermsInstruction,
} from "../../generated/novate/instructions";
import { findDealPda, findNegotiationPda } from "../../generated/novate/pdas";
import { NOVATE_PROGRAM_ADDRESS } from "../../generated/novate/programs";
import {
  DealStatus as CodamaDealStatus,
  Party,
  priceFormula as toCodamaPriceFormula,
  type PriceFormula as CodamaPriceFormula,
  type Terms as CodamaTerms,
  type TermsArgs,
} from "../../generated/novate/types";
import type { SolanaClient } from "../solana-client";
import {
  calculateBuyout,
  calculatePaymentSplit,
  isValidCategory,
  utf8ByteLength,
  validateNegotiableTerms,
} from "./math";
import type {
  BuyoutBreakdown,
  CreateDealInput,
  Deal,
  DealCategory,
  DealStatus,
  NegotiableTerms,
  Negotiation,
  NovateClient,
  PaymentSplit,
  PriceFormula,
  UpdateTermsInput,
} from "./types";

const SYSTEM_PROGRAM_ADDRESS = "11111111111111111111111111111111";

// Offsets en la cuenta Negotiation: discriminador (8), deal (32), dev (32), operator (32).
const NEGOTIATION_DEV_OFFSET = 40n;
const NEGOTIATION_OPERATOR_OFFSET = 72n;

type SendInstructionsFn = (params: {
  instructions: readonly Instruction[];
}) => Promise<string>;

function mapStatus(status: CodamaDealStatus): DealStatus {
  switch (status) {
    case CodamaDealStatus.Open:
      return "Open";
    case CodamaDealStatus.Active:
      return "Active";
    case CodamaDealStatus.Bought:
      return "Bought";
    case CodamaDealStatus.Reverted:
      return "Reverted";
  }
}

function mapPriceFormula(formula: CodamaPriceFormula): PriceFormula {
  switch (formula.__kind) {
    case "Fixed":
      return { kind: "fixed", amount: formula.price };
    case "Tiered":
      return {
        kind: "tiers",
        tiers: formula.tiers.map((t) => ({
          min: t.min,
          max: t.max,
          price: t.price,
        })),
      };
    case "Multiple":
      return { kind: "multiple", multiplier: Number(formula.multiplier) };
  }
}

function toProgramPriceFormula(formula: PriceFormula) {
  switch (formula.kind) {
    case "fixed":
      return toCodamaPriceFormula("Fixed", { price: formula.amount });
    case "tiers":
      return toCodamaPriceFormula("Tiered", {
        tiers: formula.tiers.map((t) => ({
          min: t.min,
          max: t.max,
          price: t.price,
        })),
      });
    case "multiple":
      return toCodamaPriceFormula("Multiple", {
        multiplier: BigInt(formula.multiplier),
      });
  }
}

function toProgramTerms(terms: NegotiableTerms): TermsArgs {
  return {
    splitDevBps: terms.splitDevBps,
    threshold: terms.threshold,
    requiredStreak: terms.requiredStreak,
    periodSecs: BigInt(terms.periodSecs),
    inactivitySecs: BigInt(terms.inactivitySecs),
    price: toProgramPriceFormula(terms.priceFormula),
  };
}

function mapTerms(terms: CodamaTerms): NegotiableTerms {
  return {
    splitDevBps: terms.splitDevBps,
    threshold: terms.threshold,
    requiredStreak: terms.requiredStreak,
    periodSecs: Number(terms.periodSecs),
    inactivitySecs: Number(terms.inactivitySecs),
    priceFormula: mapPriceFormula(terms.price),
  };
}

function mapOnchainNegotiation(
  account: Account<CodamaNegotiation>,
  dealNumericId: bigint
): Negotiation {
  const { data } = account;
  return {
    ...mapTerms(data.terms),
    id: account.address,
    dealId: data.deal,
    dealNumericId,
    dev: data.dev,
    operator: data.operator,
    lastOfferBy: data.lastOfferBy === Party.Dev ? "Dev" : "Operator",
    // La cuenta no guarda fechas (solo condiciones): el front no las usa para decidir.
    createdAt: 0,
    updatedAt: 0,
  };
}

export function mapOnchainDeal(account: Account<CodamaDeal>): Deal {
  const { data } = account;
  const status = mapStatus(data.status);
  const monthlyRevenue = data.buyoutUnlocked ? data.monthlyRevenue : null;
  const category: DealCategory = isValidCategory(data.category)
    ? data.category
    : 5;

  const deal: Deal = {
    id: account.address,
    dealId: data.dealId,
    productName: data.name,
    productUrl: data.url,
    description: data.description,
    category,
    imageUrl: data.imageUrl,
    termsVersion: data.termsVersion,
    dev: data.dev,
    operator: data.operator === SYSTEM_PROGRAM_ADDRESS ? null : data.operator,
    treasury: data.treasury,
    mint: data.mint,
    status,
    platformFeeBps: data.feeBps,
    splitDevBps: data.splitDevBps,
    threshold: data.threshold,
    requiredStreak: data.requiredStreak,
    periodSecs: Number(data.periodSecs),
    inactivitySecs: Number(data.inactivitySecs),
    priceFormula: mapPriceFormula(data.price),
    createdAt:
      data.acceptedAt > 0n ? Number(data.acceptedAt) : Number(data.dealId),
    acceptedAt: data.acceptedAt === 0n ? null : Number(data.acceptedAt),
    lastPaymentAt:
      data.lastPaymentAt === 0n ? null : Number(data.lastPaymentAt),
    closedPeriods: Number(data.currentPeriod),
    currentPeriodRevenue: data.currentPeriodRevenue,
    streak: data.streak,
    streakRevenue: data.streakRevenue,
    buyoutUnlocked: data.buyoutUnlocked,
    monthlyRevenue,
    buyoutPaid: data.buyoutPaid,
    totalPaid: data.totalPaid,
    totalPlatform: data.totalPlatform,
    totalDev: data.totalDev,
    totalOperator: data.totalOperator,
    boughtPrice: null,
    events: [],
  };

  if (status === "Bought") {
    deal.boughtPrice = data.buyoutPrice;
  }

  return deal;
}

export async function deriveAta(
  owner: Address,
  mint: Address
): Promise<Address> {
  const [pda] = await findAssociatedTokenPda({
    owner,
    mint,
    tokenProgram: TOKEN_PROGRAM_ADDRESS,
  });
  return pda;
}

async function buildMissingRecipientAtaInstructions(
  rpc: SolanaClient["rpc"],
  payer: TransactionSigner,
  mint: Address,
  owners: Address[]
): Promise<Instruction[]> {
  const uniqueOwners = Array.from(new Set(owners));
  const atas = await Promise.all(
    uniqueOwners.map((owner) => deriveAta(owner, mint))
  );
  const encodedAccounts = await fetchEncodedAccounts(rpc, atas, {
    commitment: "confirmed",
  });

  const instructions: Instruction[] = [];
  for (let i = 0; i < encodedAccounts.length; i += 1) {
    if (!encodedAccounts[i].exists) {
      instructions.push(
        getCreateAssociatedTokenIdempotentInstruction({
          payer,
          ata: atas[i],
          owner: uniqueOwners[i],
          mint,
        })
      );
    }
  }
  return instructions;
}

export async function listOnchainDeals(
  rpc: SolanaClient["rpc"]
): Promise<Deal[]> {
  const discriminatorBase58 = getBase58Decoder().decode(
    DEAL_DISCRIMINATOR
  ) as Base58EncodedBytes;

  const accounts = await rpc
    .getProgramAccounts(NOVATE_PROGRAM_ADDRESS, {
      encoding: "base64",
      commitment: "confirmed",
      filters: [
        {
          memcmp: {
            offset: 0n,
            bytes: discriminatorBase58,
            encoding: "base58",
          },
        },
      ],
    })
    .send();

  const deals: Deal[] = [];
  for (const item of accounts) {
    try {
      const encoded = parseBase64RpcAccount(item.pubkey, item.account);
      if (encoded.data.length < 8) continue;
      const decoded = decodeDeal(encoded);
      deals.push(mapOnchainDeal(decoded));
    } catch {
      // Cuentas viejas que no decodifiquen se saltean sin romper la página.
    }
  }

  return deals.sort((a, b) => {
    if (b.dealId !== a.dealId) return b.dealId > a.dealId ? 1 : -1;
    return a.id.localeCompare(b.id);
  });
}

export async function fetchOnchainDeal(
  rpc: SolanaClient["rpc"],
  id: string
): Promise<Deal | null> {
  if (!isAddress(id)) return null;
  try {
    const maybe = await fetchMaybeDeal(rpc, address(id), {
      commitment: "confirmed",
    });
    if (!maybe.exists) return null;
    return mapOnchainDeal(maybe);
  } catch {
    return null;
  }
}

export async function listOnchainNegotiationsForWallet(
  rpc: SolanaClient["rpc"],
  walletAddress: string
): Promise<Negotiation[]> {
  if (!isAddress(walletAddress)) return [];
  const discriminatorBase58 = getBase58Decoder().decode(
    NEGOTIATION_DISCRIMINATOR
  ) as Base58EncodedBytes;

  // Solo las negociaciones donde la wallet es parte (dev u operador).
  const byOffset = (offset: bigint) =>
    rpc
      .getProgramAccounts(NOVATE_PROGRAM_ADDRESS, {
        encoding: "base64",
        commitment: "confirmed",
        filters: [
          {
            memcmp: {
              offset: 0n,
              bytes: discriminatorBase58,
              encoding: "base58",
            },
          },
          {
            memcmp: {
              offset,
              bytes: walletAddress as unknown as Base58EncodedBytes,
              encoding: "base58",
            },
          },
        ],
      })
      .send();

  const [asDev, asOperator] = await Promise.all([
    byOffset(NEGOTIATION_DEV_OFFSET),
    byOffset(NEGOTIATION_OPERATOR_OFFSET),
  ]);

  const decoded: Account<CodamaNegotiation>[] = [];
  const seen = new Set<string>();
  for (const item of [...asDev, ...asOperator]) {
    if (seen.has(item.pubkey)) continue;
    seen.add(item.pubkey);
    try {
      decoded.push(
        decodeNegotiation(parseBase64RpcAccount(item.pubkey, item.account))
      );
    } catch {
      // Cuentas que no decodifiquen se saltean.
    }
  }

  // El id numérico del acuerdo, si el acuerdo todavía existe (puede estar despublicado).
  const dealAddrs = Array.from(new Set(decoded.map((n) => n.data.deal)));
  const dealIds = new Map<string, bigint>();
  if (dealAddrs.length > 0) {
    const encodedDeals = await fetchEncodedAccounts(rpc, dealAddrs, {
      commitment: "confirmed",
    });
    encodedDeals.forEach((acc, i) => {
      if (!acc.exists) return;
      try {
        dealIds.set(dealAddrs[i], decodeDeal(acc).data.dealId);
      } catch {
        // acuerdo viejo: sin id
      }
    });
  }

  return decoded.map((n) =>
    mapOnchainNegotiation(n, dealIds.get(n.data.deal) ?? 0n)
  );
}

async function fetchOnchainNegotiation(
  rpc: SolanaClient["rpc"],
  negotiationAddr: Address
): Promise<Negotiation | null> {
  const maybe = await fetchMaybeNegotiation(rpc, negotiationAddr, {
    commitment: "confirmed",
  });
  if (!maybe.exists) return null;
  const deal = await fetchMaybeDeal(rpc, maybe.data.deal, {
    commitment: "confirmed",
  }).catch(() => null);
  return mapOnchainNegotiation(
    maybe,
    deal && deal.exists ? deal.data.dealId : 0n
  );
}

export function createOnchainNovateClient({
  rpc,
  signer,
  send,
  onMutated,
}: {
  rpc: SolanaClient["rpc"];
  signer: TransactionSigner | undefined;
  send: SendInstructionsFn;
  onMutated?: (dealId?: string) => Promise<void> | void;
}): NovateClient {
  const requireSigner = (): TransactionSigner => {
    if (!signer) {
      throw new Error("Conectá tu wallet para firmar la transacción.");
    }
    return signer;
  };

  return {
    listDeals: () => listOnchainDeals(rpc),
    getDeal: (id: string) => fetchOnchainDeal(rpc, id),

    async createDeal(input: CreateDealInput) {
      const activeSigner = requireSigner();
      const name = input.productName.trim();
      const url = input.productUrl.trim();
      const mintText = input.mint.trim();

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
      if (!isAddress(mintText)) {
        throw new Error("El mint del token USDC no es una dirección válida.");
      }
      const termsErr = validateNegotiableTerms(input);
      if (termsErr) {
        throw new Error(termsErr);
      }

      const dealId = BigInt(Date.now());
      const [dealPda] = await findDealPda({
        dev: activeSigner.address,
        dealId,
      });

      const ix = await getCreateDealInstructionAsync({
        dev: activeSigner,
        deal: dealPda,
        mint: address(mintText),
        dealId,
        name,
        url,
        description: input.description.trim(),
        category: input.category,
        imageUrl: input.imageUrl.trim(),
        splitDevBps: input.splitDevBps,
        threshold: input.threshold,
        requiredStreak: input.requiredStreak,
        periodSecs: BigInt(input.periodSecs),
        inactivitySecs: BigInt(input.inactivitySecs),
        price: toProgramPriceFormula(input.priceFormula),
      });

      const signature = await send({ instructions: [ix] });
      const fetched = await fetchDeal(rpc, dealPda, {
        commitment: "confirmed",
      });
      const deal = mapOnchainDeal(fetched);
      await onMutated?.(deal.id);
      return { deal, signature };
    },

    async updateTerms(id: string, input: UpdateTermsInput) {
      const activeSigner = requireSigner();
      if (!isAddress(id)) {
        throw new Error("La dirección del acuerdo no es válida.");
      }
      const termsErr = validateNegotiableTerms(input);
      if (termsErr) throw new Error(termsErr);
      const dealAddr = address(id);
      const ix = getUpdateTermsInstruction({
        dev: activeSigner,
        deal: dealAddr,
        terms: toProgramTerms(input),
        description:
          input.description === undefined ? null : input.description.trim(),
        category: input.category === undefined ? null : input.category,
        imageUrl: input.imageUrl === undefined ? null : input.imageUrl.trim(),
      });
      const signature = await send({ instructions: [ix] });
      const fetched = await fetchDeal(rpc, dealAddr, {
        commitment: "confirmed",
      });
      const deal = mapOnchainDeal(fetched);
      await onMutated?.(deal.id);
      return { deal, signature };
    },

    async closeDeal(id: string) {
      const activeSigner = requireSigner();
      if (!isAddress(id)) {
        throw new Error("La dirección del acuerdo no es válida.");
      }
      const ix = getCloseDealInstruction({
        dev: activeSigner,
        deal: address(id),
      });
      const signature = await send({ instructions: [ix] });
      await onMutated?.(id);
      return { signature };
    },

    async acceptDeal(
      id: string,
      _operatorAddress: string,
      expectedVersion: number
    ) {
      const activeSigner = requireSigner();
      if (!isAddress(id)) {
        throw new Error("La dirección del acuerdo no es válida.");
      }
      const dealAddr = address(id);
      const current = await fetchDeal(rpc, dealAddr);
      if (current.data.dev === activeSigner.address) {
        throw new Error(
          "El operador tiene que ser una wallet distinta del dev."
        );
      }
      const ix = getAcceptDealInstruction({
        operator: activeSigner,
        deal: dealAddr,
        expectedVersion,
      });
      const signature = await send({ instructions: [ix] });
      const fetched = await fetchDeal(rpc, dealAddr, {
        commitment: "confirmed",
      });
      const deal = mapOnchainDeal(fetched);
      await onMutated?.(deal.id);
      return { deal, signature };
    },

    async payDeal(id: string, _payerAddress: string, amount: bigint) {
      const activeSigner = requireSigner();
      if (!isAddress(id)) {
        throw new Error("La dirección del acuerdo no es válida.");
      }
      if (amount <= 0n) {
        throw new Error("El monto a cobrar debe ser mayor a 0 USDC.");
      }

      const dealAddr = address(id);
      const onchain = await fetchDeal(rpc, dealAddr, {
        commitment: "confirmed",
      });
      if (onchain.data.status !== CodamaDealStatus.Active) {
        throw new Error("Solo se puede cobrar en un acuerdo Activo.");
      }

      const mint = onchain.data.mint;
      const [payerToken, treasuryToken, devToken, operatorToken] =
        await Promise.all([
          deriveAta(activeSigner.address, mint),
          deriveAta(onchain.data.treasury, mint),
          deriveAta(onchain.data.dev, mint),
          deriveAta(onchain.data.operator, mint),
        ]);

      const payerAtaInfo = await fetchEncodedAccount(rpc, payerToken, {
        commitment: "confirmed",
      });
      if (!payerAtaInfo.exists) {
        throw new Error(
          "Tu wallet no tiene cuenta de USDC (ATA) para este token."
        );
      }

      const recipientAtaIxs = await buildMissingRecipientAtaInstructions(
        rpc,
        activeSigner,
        mint,
        [onchain.data.treasury, onchain.data.dev, onchain.data.operator]
      );

      const payIx = getPayInstruction({
        payer: activeSigner,
        deal: dealAddr,
        mint,
        payerToken,
        treasuryToken,
        devToken,
        operatorToken,
        amount,
      });

      const signature = await send({
        instructions: [...recipientAtaIxs, payIx],
      });

      const split: PaymentSplit = calculatePaymentSplit(
        amount,
        onchain.data.feeBps,
        onchain.data.splitDevBps
      );

      const fetched = await fetchDeal(rpc, dealAddr, {
        commitment: "confirmed",
      });
      const deal = mapOnchainDeal(fetched);
      await onMutated?.(deal.id);
      return { deal, signature, split };
    },

    async buyoutDeal(id: string) {
      const activeSigner = requireSigner();
      if (!isAddress(id)) {
        throw new Error("La dirección del acuerdo no es válida.");
      }

      const dealAddr = address(id);
      const onchain = await fetchDeal(rpc, dealAddr, {
        commitment: "confirmed",
      });
      if (onchain.data.status !== CodamaDealStatus.Active) {
        throw new Error(
          "El acuerdo debe estar Activo para ejecutar la compra."
        );
      }
      if (onchain.data.operator !== activeSigner.address) {
        throw new Error("Solo el operador titular puede ejecutar la compra.");
      }
      const before = mapOnchainDeal(onchain);
      const preCalc = calculateBuyout(before, before.monthlyRevenue);

      const mint = onchain.data.mint;
      const [operatorToken, treasuryToken, devToken] = await Promise.all([
        deriveAta(activeSigner.address, mint),
        deriveAta(onchain.data.treasury, mint),
        deriveAta(onchain.data.dev, mint),
      ]);

      const operatorAtaInfo = await fetchEncodedAccount(rpc, operatorToken, {
        commitment: "confirmed",
      });
      if (!operatorAtaInfo.exists) {
        throw new Error(
          "La wallet del operador no tiene cuenta de USDC (ATA) para pagar la compra."
        );
      }

      const recipientAtaIxs = await buildMissingRecipientAtaInstructions(
        rpc,
        activeSigner,
        mint,
        [onchain.data.treasury, onchain.data.dev]
      );

      const buyoutIx = getBuyoutInstruction({
        operator: activeSigner,
        deal: dealAddr,
        mint,
        operatorToken,
        treasuryToken,
        devToken,
      });

      const signature = await send({
        instructions: [...recipientAtaIxs, buyoutIx],
      });

      const fetched = await fetchDeal(rpc, dealAddr, {
        commitment: "confirmed",
      });
      const deal = mapOnchainDeal(fetched);
      const buyout: BuyoutBreakdown = preCalc.ok
        ? preCalc.breakdown
        : { price: 0n, totalPrice: 0n, paid: 0n, fee: 0n, devReceives: 0n };

      await onMutated?.(deal.id);
      return { deal, signature, buyout };
    },

    async revertDeal(id: string) {
      const activeSigner = requireSigner();
      if (!isAddress(id)) {
        throw new Error("La dirección del acuerdo no es válida.");
      }
      const dealAddr = address(id);
      const ix = getRevertInstruction({
        caller: activeSigner,
        deal: dealAddr,
      });
      const signature = await send({ instructions: [ix] });
      const fetched = await fetchDeal(rpc, dealAddr, {
        commitment: "confirmed",
      });
      const deal = mapOnchainDeal(fetched);
      await onMutated?.(deal.id);
      return { deal, signature };
    },

    async listNegotiationsForWallet(walletAddress: string) {
      return listOnchainNegotiationsForWallet(rpc, walletAddress);
    },

    async getNegotiation(dealId: string, operatorAddress: string) {
      if (!isAddress(dealId) || !isAddress(operatorAddress)) return null;
      const [pda] = await findNegotiationPda({
        deal: address(dealId),
        operator: address(operatorAddress),
      });
      return fetchOnchainNegotiation(rpc, pda).catch(() => null);
    },

    async openNegotiation(dealId: string, terms: NegotiableTerms) {
      const activeSigner = requireSigner();
      if (!isAddress(dealId)) {
        throw new Error("La dirección del acuerdo no es válida.");
      }
      const termsErr = validateNegotiableTerms(terms);
      if (termsErr) throw new Error(termsErr);
      const dealAddr = address(dealId);
      const current = await fetchDeal(rpc, dealAddr, {
        commitment: "confirmed",
      });
      if (current.data.dev === activeSigner.address) {
        throw new Error("El dev no puede negociar su propio proyecto.");
      }
      const [negotiationPda] = await findNegotiationPda({
        deal: dealAddr,
        operator: activeSigner.address,
      });
      const ix = await getOpenNegotiationInstructionAsync({
        operator: activeSigner,
        deal: dealAddr,
        negotiation: negotiationPda,
        terms: toProgramTerms(terms),
      });
      const signature = await send({ instructions: [ix] });
      const negotiation = await fetchOnchainNegotiation(rpc, negotiationPda);
      if (!negotiation)
        throw new Error("No se encontró la negociación creada.");
      await onMutated?.(dealId);
      return { negotiation, signature };
    },

    async counterOffer(negotiationId: string, terms: NegotiableTerms) {
      const activeSigner = requireSigner();
      if (!isAddress(negotiationId)) {
        throw new Error("La dirección de la negociación no es válida.");
      }
      const termsErr = validateNegotiableTerms(terms);
      if (termsErr) throw new Error(termsErr);
      const negAddr = address(negotiationId);
      const current = await fetchOnchainNegotiation(rpc, negAddr);
      if (!current) throw new Error("No se encontró la negociación.");
      const ix = getCounterOfferInstruction({
        signer: activeSigner,
        deal: address(current.dealId),
        negotiation: negAddr,
        terms: toProgramTerms(terms),
      });
      const signature = await send({ instructions: [ix] });
      const negotiation = await fetchOnchainNegotiation(rpc, negAddr);
      if (!negotiation) throw new Error("No se encontró la negociación.");
      await onMutated?.(negotiation.dealId);
      return { negotiation, signature };
    },

    async acceptNegotiation(negotiationId: string) {
      const activeSigner = requireSigner();
      if (!isAddress(negotiationId)) {
        throw new Error("La dirección de la negociación no es válida.");
      }
      const negAddr = address(negotiationId);
      const neg = await fetchNegotiation(rpc, negAddr, {
        commitment: "confirmed",
      });
      const ix = getAcceptNegotiationInstruction({
        signer: activeSigner,
        deal: neg.data.deal,
        negotiation: negAddr,
        operator: neg.data.operator,
      });
      const signature = await send({ instructions: [ix] });
      const fetched = await fetchDeal(rpc, neg.data.deal, {
        commitment: "confirmed",
      });
      const deal = mapOnchainDeal(fetched);
      await onMutated?.(deal.id);
      return { deal, signature };
    },

    async closeNegotiation(negotiationId: string) {
      const activeSigner = requireSigner();
      if (!isAddress(negotiationId)) {
        throw new Error("La dirección de la negociación no es válida.");
      }
      const negAddr = address(negotiationId);
      const neg = await fetchNegotiation(rpc, negAddr, {
        commitment: "confirmed",
      });
      const ix = getCloseNegotiationInstruction({
        signer: activeSigner,
        negotiation: negAddr,
        operator: neg.data.operator,
      });
      const signature = await send({ instructions: [ix] });
      await onMutated?.(neg.data.deal);
      return { signature };
    },
  };
}
