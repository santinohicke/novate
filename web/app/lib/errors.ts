import { isSolanaError } from "@solana/kit";
import {
  NOVATE_ERROR__BUYOUT_LOCKED,
  NOVATE_ERROR__BUYOUT_UNLOCKED_NO_REVERT,
  NOVATE_ERROR__DEAL_NOT_ACTIVE,
  NOVATE_ERROR__DEAL_NOT_OPEN,
  NOVATE_ERROR__INACTIVITY_NOT_REACHED,
  NOVATE_ERROR__INVALID_INACTIVITY,
  NOVATE_ERROR__INVALID_PERIOD,
  NOVATE_ERROR__INVALID_PRICE_FORMULA,
  NOVATE_ERROR__INVALID_SPLIT,
  NOVATE_ERROR__INVALID_STREAK,
  NOVATE_ERROR__INVALID_TIERS,
  NOVATE_ERROR__MATH_OVERFLOW,
  NOVATE_ERROR__NAME_TOO_LONG,
  NOVATE_ERROR__NO_MATCHING_TIER,
  NOVATE_ERROR__NOT_OPERATOR,
  NOVATE_ERROR__SELF_ACCEPT,
  NOVATE_ERROR__URL_TOO_LONG,
  NOVATE_ERROR__WRONG_DESTINATION,
  NOVATE_ERROR__WRONG_MINT,
  NOVATE_ERROR__ZERO_AMOUNT,
  NOVATE_ERROR__ZERO_PRICE,
} from "../generated/novate/errors";
import type { AppLang } from "./novate/math";

const NOVATE_ERRORS: Record<number, { en: string; es: string }> = {
  [NOVATE_ERROR__DEAL_NOT_OPEN]: {
    en: "The deal is no longer Open.",
    es: "El acuerdo no está Abierto.",
  },
  [NOVATE_ERROR__DEAL_NOT_ACTIVE]: {
    en: "The deal is not Active.",
    es: "El acuerdo no está Activo.",
  },
  [NOVATE_ERROR__NAME_TOO_LONG]: {
    en: "Product name exceeds 32 bytes.",
    es: "El nombre del producto supera los 32 bytes.",
  },
  [NOVATE_ERROR__URL_TOO_LONG]: {
    en: "Product link exceeds 128 bytes.",
    es: "El link del producto supera los 128 bytes.",
  },
  [NOVATE_ERROR__INVALID_SPLIT]: {
    en: "Invalid split: dev percentage must be between 0% and 100%.",
    es: "Reparto inválido: el porcentaje del dev debe estar entre 0% y 100%.",
  },
  [NOVATE_ERROR__INVALID_STREAK]: {
    en: "Required streak must be at least 1 period.",
    es: "La racha requerida debe ser al menos 1.",
  },
  [NOVATE_ERROR__INVALID_PERIOD]: {
    en: "Period duration must be greater than 0 seconds.",
    es: "La duración del período debe ser mayor a 0 segundos.",
  },
  [NOVATE_ERROR__INVALID_INACTIVITY]: {
    en: "Inactivity timeout must be greater than 0 seconds.",
    es: "El plazo máximo sin ventas debe ser mayor a 0 segundos.",
  },
  [NOVATE_ERROR__INVALID_PRICE_FORMULA]: {
    en: "Invalid buyout price formula.",
    es: "Fórmula de precio de compra inválida.",
  },
  [NOVATE_ERROR__ZERO_AMOUNT]: {
    en: "Amount must be greater than 0.",
    es: "El monto debe ser mayor a 0.",
  },
  [NOVATE_ERROR__MATH_OVERFLOW]: {
    en: "Arithmetic overflow in calculation.",
    es: "Desborde aritmético en el cálculo.",
  },
  [NOVATE_ERROR__WRONG_MINT]: {
    en: "Token mint does not match the deal mint.",
    es: "El token no coincide con el mint del acuerdo.",
  },
  [NOVATE_ERROR__WRONG_DESTINATION]: {
    en: "Destination account does not belong to the expected deal party.",
    es: "La cuenta de destino no pertenece a la parte esperada del acuerdo.",
  },
  [NOVATE_ERROR__INVALID_TIERS]: {
    en: "Invalid price tiers (unsorted, overlapping, or empty).",
    es: "Tramos de precio inválidos (desordenados, superpuestos o vacíos).",
  },
  [NOVATE_ERROR__NOT_OPERATOR]: {
    en: "Only the licensed operator can execute the buyout.",
    es: "Solo el operador titular de la licencia puede comprar.",
  },
  [NOVATE_ERROR__BUYOUT_LOCKED]: {
    en: "Buyout is not unlocked yet for this deal.",
    es: "La compra todavía no está habilitada para este acuerdo.",
  },
  [NOVATE_ERROR__NO_MATCHING_TIER]: {
    en: "Average monthly revenue does not match any tier.",
    es: "El ingreso mensual promedio queda fuera de todos los tramos definidos.",
  },
  [NOVATE_ERROR__INACTIVITY_NOT_REACHED]: {
    en: "Inactivity timeout has not elapsed yet.",
    es: "Todavía no venció el plazo máximo sin ventas para revertir.",
  },
  [NOVATE_ERROR__SELF_ACCEPT]: {
    en: "Operator wallet must be different from the dev wallet.",
    es: "El operador tiene que ser una wallet distinta del dev.",
  },
  [NOVATE_ERROR__BUYOUT_UNLOCKED_NO_REVERT]: {
    en: "Buyout is already unlocked: deal cannot be reverted.",
    es: "La compra ya está habilitada: el acuerdo no se puede revertir.",
  },
  [NOVATE_ERROR__ZERO_PRICE]: {
    en: "Buyout price must be greater than 0.",
    es: "El precio de compra debe ser mayor a 0.",
  },
  // Nuevos códigos definidos en diseno.md T1 (6021..6026)
  6021: {
    en: "The dev updated the published terms. Please review the new version before signing.",
    es: "El dev editó las condiciones publicadas. Revisá la nueva versión antes de firmar.",
  },
  6022: {
    en: "Description exceeds 200 bytes.",
    es: "La descripción supera los 200 bytes.",
  },
  6023: {
    en: "Your wallet is not a party to this deal or negotiation.",
    es: "Tu wallet no es parte de este acuerdo o negociación.",
  },
  6024: {
    en: "It is the other party's turn to respond.",
    es: "Es el turno de la otra parte para responder.",
  },
  6025: {
    en: "Invalid category selected.",
    es: "Categoría inválida.",
  },
  6026: {
    en: "Image URL exceeds 200 bytes.",
    es: "El link de la imagen supera los 200 bytes.",
  },
  6027: {
    en: "This negotiation belongs to an earlier listing of this deal.",
    es: "La negociación es de una publicación anterior de este acuerdo.",
  },
};

function findNovateCustomCode(err: unknown): number | null {
  let current: unknown = err;
  while (current != null) {
    if (isSolanaError(current)) {
      const ctx = current.context as { code?: unknown } | undefined;
      if (typeof ctx?.code === "number" && ctx.code in NOVATE_ERRORS) {
        return ctx.code;
      }
    }
    if (current instanceof Error) {
      const hexMatch = current.message.match(
        /custom program error:\s*0x([0-9a-f]+)/i
      );
      if (hexMatch) {
        const parsed = Number.parseInt(hexMatch[1], 16);
        if (parsed in NOVATE_ERRORS) {
          return parsed;
        }
      }
      current = current.cause;
    } else {
      break;
    }
  }
  return null;
}

/** Mensajes de validación del cliente on-chain (`onchain.ts`, `math.ts`): se escriben en español y acá se traducen. */
const CLIENT_ERRORS_EN = new Map<string, string>([
  [
    "Conectá tu wallet para firmar la transacción.",
    "Connect your wallet to sign the transaction.",
  ],
  [
    "El nombre del producto es obligatorio y debe tener hasta 32 bytes.",
    "The product name is required and must be up to 32 bytes.",
  ],
  [
    "El link del producto es obligatorio y debe tener hasta 128 bytes.",
    "The product link is required and must be up to 128 bytes.",
  ],
  [
    "El mint del token USDC no es una dirección válida.",
    "The USDC token mint is not a valid address.",
  ],
  ["La dirección del acuerdo no es válida.", "The deal address is not valid."],
  [
    "El operador tiene que ser una wallet distinta del dev.",
    "The operator must be a different wallet from the dev.",
  ],
  [
    "El monto a cobrar debe ser mayor a 0 USDC.",
    "The amount must be greater than 0 USDC.",
  ],
  [
    "Solo se puede cobrar en un acuerdo Activo.",
    "Payments are only accepted on an Active deal.",
  ],
  [
    "Tu wallet no tiene cuenta de USDC (ATA) para este token.",
    "Your wallet has no USDC token account (ATA) for this mint.",
  ],
  [
    "El acuerdo debe estar Activo para ejecutar la compra.",
    "The deal must be Active to execute the buyout.",
  ],
  [
    "Solo el operador titular puede ejecutar la compra.",
    "Only the deal operator can execute the buyout.",
  ],
  [
    "La wallet del operador no tiene cuenta de USDC (ATA) para pagar la compra.",
    "The operator wallet has no USDC token account (ATA) to pay the buyout.",
  ],
  [
    "El dev no puede negociar su propio proyecto.",
    "The dev can't negotiate on their own project.",
  ],
  [
    "No se encontró la negociación creada.",
    "The new negotiation was not found.",
  ],
  ["No se encontró la negociación.", "Negotiation not found."],
  [
    "La dirección de la negociación no es válida.",
    "The negotiation address is not valid.",
  ],
  [
    "El precio fijo debe ser mayor a 0 USDC.",
    "The fixed price must be greater than 0 USDC.",
  ],
  [
    "El multiplicador debe ser un número entero mayor o igual a 1.",
    "The multiplier must be a whole number of at least 1.",
  ],
  [
    "La tabla por niveles debe tener entre 1 y 5 tramos.",
    "The tier table must have between 1 and 5 tiers.",
  ],
  [
    "El reparto para el dev debe estar entre 0% y 100%.",
    "The dev split must be between 0% and 100%.",
  ],
  [
    "La meta por período debe ser mayor a 0 USDC.",
    "The period goal must be greater than 0 USDC.",
  ],
  [
    "La cantidad de períodos seguidos debe ser al menos 1.",
    "The required streak must be at least 1 period.",
  ],
  [
    "La duración del período debe ser mayor a 0 segundos.",
    "The period duration must be greater than 0 seconds.",
  ],
  [
    "El plazo máximo sin ventas debe ser mayor a 0 segundos.",
    "The inactivity window must be greater than 0 seconds.",
  ],
]);
const TIER_ERRORS_EN: [RegExp, string][] = [
  [
    /^Tramo (\d+): el mínimo debe ser menor al máximo\.$/,
    "Tier $1: the minimum must be lower than the maximum.",
  ],
  [
    /^Tramo (\d+): el precio de compra debe ser mayor a 0 USDC\.$/,
    "Tier $1: the buyout price must be greater than 0 USDC.",
  ],
  [
    /^Tramo (\d+): los tramos deben ir ordenados.*$/,
    "Tier $1: tiers must be sorted and must not overlap (previous max <= next min).",
  ],
];

/** Traduce al inglés un mensaje de validación del cliente; si no es uno conocido, lo devuelve igual. */
export function localizeClientError(message: string, lang: AppLang): string {
  if (lang !== "en") return message;
  const direct = CLIENT_ERRORS_EN.get(message);
  if (direct) return direct;
  for (const [re, en] of TIER_ERRORS_EN)
    if (re.test(message)) return message.replace(re, en);
  return message;
}

export function parseTransactionError(
  err: unknown,
  lang: AppLang = "en"
): string {
  const deepest = getDeepestMessage(err);

  if (
    deepest.includes("User rejected") ||
    deepest.includes("rejected the request")
  ) {
    return lang === "en"
      ? "Transaction rejected in wallet."
      : "La transacción fue rechazada en la wallet.";
  }

  const programCode = findNovateCustomCode(err);
  if (programCode !== null) {
    return NOVATE_ERRORS[programCode][lang];
  }

  if (
    deepest.includes("insufficient lamports") ||
    deepest.includes("Attempt to debit an account")
  ) {
    return lang === "en"
      ? "Insufficient balance in wallet (SOL for fees or USDC to transfer)."
      : "Saldo insuficiente en la wallet (SOL para fees o USDC para transferir).";
  }

  const localized = localizeClientError(deepest, lang);
  return localized.length > 220 ? `${localized.slice(0, 220)}...` : localized;
}

function getDeepestMessage(err: unknown): string {
  let deepest = err instanceof Error ? err.message : String(err);
  let current: unknown = err;

  while (current instanceof Error && current.cause) {
    current = current.cause;
    if (current instanceof Error && current.message) {
      deepest = current.message;
    }
  }

  return deepest;
}
