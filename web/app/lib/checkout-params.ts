import type { AppLang } from "./novate/math";
import { USDC_DECIMALS, USDC_UNIT } from "./novate/types";

export const NOVATE_PUBLIC_ORIGIN = "https://novate.pages.dev";

const U64_MAX = 18_446_744_073_709_551_615n;

export type ParsedCheckoutAmount = {
  formatted: string;
  units: bigint;
};

export type ParsedCheckoutReturnUrl = {
  url: string;
  domain: string;
};

/**
 * Validates and parses a USDC amount from a checkout query parameter or builder input.
 * Accepts only positive decimal numbers with up to 6 fractional digits.
 */
export function parseCheckoutAmount(
  raw: string | null | undefined
): ParsedCheckoutAmount | null {
  if (!raw) return null;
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
    const units = BigInt(wholePart) * USDC_UNIT + BigInt(paddedFrac);
    if (units <= 0n || units > U64_MAX) {
      return null;
    }
    return { formatted: normalized, units };
  } catch {
    return null;
  }
}

/**
 * Validates a return URL for checkout redirection.
 * Accepts only https:// URLs or http://localhost (with optional port).
 * Rejects javascript:, data:, plain http:// on non-localhost hosts, or embedded credentials.
 */
export function parseCheckoutReturnUrl(
  raw: string | null | undefined
): ParsedCheckoutReturnUrl | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.username || parsed.password) {
    return null;
  }

  const protocol = parsed.protocol.toLowerCase();
  const hostname = parsed.hostname.toLowerCase();

  const isHttps = protocol === "https:" && hostname.length > 0;
  const isLocalhostHttp = protocol === "http:" && hostname === "localhost";

  if (!isHttps && !isLocalhostHttp) {
    return null;
  }

  return {
    url: parsed.toString(),
    domain: parsed.host,
  };
}

/**
 * Appends `novate_tx=<signature>` to a validated return URL while preserving existing query parameters.
 */
export function buildReturnUrlWithTx(
  returnUrl: string,
  signature: string
): string {
  const url = new URL(returnUrl);
  url.searchParams.set("novate_tx", signature);
  return url.toString();
}

export function buildCheckoutUrl(options: {
  dealId: string;
  amount?: string;
  returnUrl?: string;
  baseOrigin?: string;
}): {
  url: string;
  amountInvalid: boolean;
  returnInvalid: boolean;
} {
  const url = new URL("/checkout", options.baseOrigin ?? NOVATE_PUBLIC_ORIGIN);
  url.searchParams.set("id", options.dealId);

  const trimmedAmount = options.amount?.trim() ?? "";
  let amountInvalid = false;
  if (trimmedAmount.length > 0) {
    const parsedAmount = parseCheckoutAmount(trimmedAmount);
    if (parsedAmount) {
      url.searchParams.set("amount", parsedAmount.formatted);
    } else {
      amountInvalid = true;
    }
  }

  const trimmedReturn = options.returnUrl?.trim() ?? "";
  let returnInvalid = false;
  if (trimmedReturn.length > 0) {
    const parsedReturn = parseCheckoutReturnUrl(trimmedReturn);
    if (parsedReturn) {
      url.searchParams.set("return", parsedReturn.url);
    } else {
      returnInvalid = true;
    }
  }

  return {
    url: url.toString(),
    amountInvalid,
    returnInvalid,
  };
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export const PAYMENT_BUTTON_INLINE_STYLE =
  "display:inline-block;padding:12px 20px;background:#171717;color:#fafafa;font-family:system-ui,-apple-system,sans-serif;font-size:14px;font-weight:600;line-height:1.2;text-decoration:none;border-radius:10px;";

/**
 * Generates a pure HTML anchor snippet (no <script>) linking to the Novate checkout.
 */
export function buildPaymentButtonHtml(options: {
  dealId: string;
  lang: AppLang;
  amount?: string;
  returnUrl?: string;
}): {
  html: string;
  checkoutUrl: string;
  label: string;
  amountInvalid: boolean;
  returnInvalid: boolean;
} {
  const { url, amountInvalid, returnInvalid } = buildCheckoutUrl({
    dealId: options.dealId,
    amount: options.amount,
    returnUrl: options.returnUrl,
  });

  const label = options.lang === "en" ? "Pay with Novate" : "Pagar con Novate";
  const html = `<a href="${escapeHtmlAttr(url)}" style="${PAYMENT_BUTTON_INLINE_STYLE}">${label}</a>`;

  return {
    html,
    checkoutUrl: url,
    label,
    amountInvalid,
    returnInvalid,
  };
}
