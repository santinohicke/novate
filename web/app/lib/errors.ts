import { isSolanaError } from "@solana/kit";
import {
  NOVATE_ERROR__BUYOUT_LOCKED,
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
  NOVATE_ERROR__URL_TOO_LONG,
  NOVATE_ERROR__WRONG_DESTINATION,
  NOVATE_ERROR__WRONG_MINT,
  NOVATE_ERROR__ZERO_AMOUNT,
} from "../generated/novate/errors";

const NOVATE_SPANISH_ERRORS: Record<number, string> = {
  [NOVATE_ERROR__DEAL_NOT_OPEN]: "El acuerdo no está Abierto.",
  [NOVATE_ERROR__DEAL_NOT_ACTIVE]: "El acuerdo no está Activo.",
  [NOVATE_ERROR__NAME_TOO_LONG]: "El nombre del producto supera los 32 bytes.",
  [NOVATE_ERROR__URL_TOO_LONG]: "La URL del producto supera los 128 bytes.",
  [NOVATE_ERROR__INVALID_SPLIT]:
    "Reparto inválido: el porcentaje del dev debe estar entre 0% y 100%.",
  [NOVATE_ERROR__INVALID_STREAK]: "La racha requerida debe ser al menos 1.",
  [NOVATE_ERROR__INVALID_PERIOD]:
    "La duración del período debe ser mayor a 0 segundos.",
  [NOVATE_ERROR__INVALID_INACTIVITY]:
    "El plazo máximo sin ventas debe ser mayor a 0 segundos.",
  [NOVATE_ERROR__INVALID_PRICE_FORMULA]:
    "Fórmula de precio de compra inválida.",
  [NOVATE_ERROR__ZERO_AMOUNT]: "El monto debe ser mayor a 0.",
  [NOVATE_ERROR__MATH_OVERFLOW]: "Desborde aritmético en el cálculo.",
  [NOVATE_ERROR__WRONG_MINT]: "El token no coincide con el mint del acuerdo.",
  [NOVATE_ERROR__WRONG_DESTINATION]:
    "La cuenta de destino no pertenece a la parte esperada del acuerdo.",
  [NOVATE_ERROR__INVALID_TIERS]:
    "Tramos de precio inválidos (desordenados, superpuestos o vacíos).",
  [NOVATE_ERROR__NOT_OPERATOR]:
    "Solo el operador titular de la licencia puede comprar.",
  [NOVATE_ERROR__BUYOUT_LOCKED]:
    "La compra todavía no está habilitada para este acuerdo.",
  [NOVATE_ERROR__NO_MATCHING_TIER]:
    "El ingreso mensual promedio queda fuera de todos los tramos definidos.",
  [NOVATE_ERROR__INACTIVITY_NOT_REACHED]:
    "Todavía no venció el plazo máximo sin ventas para revertir.",
};

function findNovateCustomCode(err: unknown): number | null {
  let current: unknown = err;
  while (current != null) {
    if (isSolanaError(current)) {
      const ctx = current.context as { code?: unknown } | undefined;
      if (typeof ctx?.code === "number" && ctx.code in NOVATE_SPANISH_ERRORS) {
        return ctx.code;
      }
    }
    if (current instanceof Error) {
      const hexMatch = current.message.match(/custom program error:\s*0x([0-9a-f]+)/i);
      if (hexMatch) {
        const parsed = Number.parseInt(hexMatch[1], 16);
        if (parsed in NOVATE_SPANISH_ERRORS) {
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

export function parseTransactionError(err: unknown): string {
  const deepest = getDeepestMessage(err);

  // Rechazo desde Wallet Standard
  if (
    deepest.includes("User rejected") ||
    deepest.includes("rejected the request")
  ) {
    return "La transacción fue rechazada en la wallet.";
  }

  const programCode = findNovateCustomCode(err);
  if (programCode !== null) {
    return NOVATE_SPANISH_ERRORS[programCode];
  }

  if (deepest.includes("insufficient lamports") || deepest.includes("Attempt to debit an account")) {
    return "Saldo insuficiente en la wallet (SOL para fees o USDC para transferir).";
  }

  return deepest.length > 220 ? `${deepest.slice(0, 220)}...` : deepest;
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
