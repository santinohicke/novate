// Cliente de subida de portadas a /api/upload (función de Cloudflare Pages + R2).
// Si la subida no está disponible, el front ofrece pegar un link o publicar sin imagen.

export type UploadWallet = {
  address: string;
  signMessage?: (message: Uint8Array) => Promise<Uint8Array>;
};
/** @deprecated usar UploadWallet */
export type UploadSigner = UploadWallet;

export const MAX_IMAGE_BYTES = 1024 * 1024;
export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

export type UploadErrorCode =
  | "bad_signature"
  | "signature_expired"
  | "file_too_large"
  | "unsupported_type"
  | "rate_limited"
  | "upload_unavailable"
  | "no_sign_message"
  | "network";

const MESSAGES: Record<UploadErrorCode, string> = {
  bad_signature: "The wallet signature was rejected. Try again.",
  signature_expired: "The wallet signature expired. Try again.",
  file_too_large: "Image exceeds the 1 MB limit.",
  unsupported_type: "Only JPG, PNG, or WebP images are allowed.",
  rate_limited:
    "Upload limit reached (5 per hour per wallet). Paste an image URL or publish without an image.",
  upload_unavailable:
    "Image upload is not available right now. Paste an image URL or publish without an image.",
  no_sign_message:
    "Your wallet can't sign messages. Paste an image URL or publish without an image.",
  network: "Network error while uploading. Paste an image URL or try again.",
};

export class UploadError extends Error {
  code: UploadErrorCode;
  constructor(code: UploadErrorCode) {
    super(MESSAGES[code]);
    this.name = "UploadError";
    this.code = code;
  }
}

/** Mensaje que firma la wallet; tiene que coincidir con functions/api/upload.ts. */
export const uploadMessage = (wallet: string, ts: string) =>
  `Novate upload\nwallet: ${wallet}\nts: ${ts}`;

function toBase64(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

const SERVER_CODES: UploadErrorCode[] = [
  "bad_signature",
  "signature_expired",
  "file_too_large",
  "unsupported_type",
  "rate_limited",
  "upload_unavailable",
];

/** Sube la imagen y devuelve su URL pública (`<origen>/api/image/<id>`). */
export async function uploadImage(
  file: File,
  wallet: UploadWallet | null
): Promise<string> {
  if (!wallet?.signMessage) throw new UploadError("no_sign_message");
  if (file.size > MAX_IMAGE_BYTES) throw new UploadError("file_too_large");
  if (file.type && !ACCEPTED_IMAGE_TYPES.includes(file.type))
    throw new UploadError("unsupported_type");

  const ts = String(Date.now());
  const sig = await wallet.signMessage(
    new TextEncoder().encode(uploadMessage(wallet.address, ts))
  );
  const form = new FormData();
  form.set("file", file);
  form.set("wallet", wallet.address);
  form.set("ts", ts);
  form.set("signature", toBase64(sig));

  let res: Response;
  try {
    res = await fetch("/api/upload", { method: "POST", body: form });
  } catch {
    throw new UploadError("network");
  }
  const body = (await res.json().catch(() => ({}))) as {
    url?: string;
    error?: string;
  };
  if (res.ok && body.url) return body.url;
  throw new UploadError(
    SERVER_CODES.find((c) => c === body.error) ?? "upload_unavailable"
  );
}
