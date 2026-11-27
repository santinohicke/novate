// POST /api/upload: sube una imagen de portada a R2 (bucket privado).
// Límites (intent negociacion, punto 1): firma Ed25519 de la wallet (≤ 5 min),
// 5/hora por wallet, 20/día por IP, 10.000/mes en total, 1 GB guardado como
// máximo, solo JPG/PNG/WebP por tipo real y hasta 1 MB. Si KV falla, se rechaza.
import { type Ctx, json } from "../_lib/shared";

const MAX_BYTES = 1024 * 1024;
const MAX_BODY = MAX_BYTES + 16 * 1024; // margen del multipart
const SIG_MAX_AGE_MS = 5 * 60 * 1000;
const PER_WALLET_HOUR = 5;
const PER_IP_DAY = 20;
const PER_MONTH = 10_000;
const TOTAL_BYTES_CAP = 1024 * 1024 * 1024;

const uploadMessage = (wallet: string, ts: string) =>
  `Novate upload\nwallet: ${wallet}\nts: ${ts}`;

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function base58Decode(s: string): Uint8Array | null {
  if (!s || s.length > 64) return null;
  let n = BigInt(0);
  for (const c of s) {
    const i = B58.indexOf(c);
    if (i < 0) return null;
    n = n * BigInt(58) + BigInt(i);
  }
  const bytes: number[] = [];
  while (n > BigInt(0)) {
    bytes.unshift(Number(n & BigInt(0xff)));
    n >>= BigInt(8);
  }
  for (const c of s) {
    if (c !== "1") break;
    bytes.unshift(0);
  }
  return new Uint8Array(bytes);
}

function base64Decode(s: string): Uint8Array | null {
  try {
    const bin = atob(s);
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

function sniff(b: Uint8Array): { ext: string; type: string } | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff)
    return { ext: "jpg", type: "image/jpeg" };
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (b.length >= 8 && png.every((v, i) => b[i] === v))
    return { ext: "png", type: "image/png" };
  const ascii = (from: number, to: number) =>
    String.fromCharCode(...b.subarray(from, to));
  if (b.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP")
    return { ext: "webp", type: "image/webp" };
  return null;
}

async function verifySignature(
  pubkey: Uint8Array,
  sig: Uint8Array,
  msg: Uint8Array
): Promise<boolean> {
  try {
    const key = await crypto.subtle.importKey(
      "raw",
      pubkey as BufferSource,
      { name: "Ed25519" },
      false,
      ["verify"]
    );
    return await crypto.subtle.verify(
      { name: "Ed25519" },
      key,
      sig as BufferSource,
      msg as BufferSource
    );
  } catch {
    return false;
  }
}

export async function onRequestPost({ request, env }: Ctx): Promise<Response> {
  const len = Number(request.headers.get("content-length") ?? "0");
  if (!len) return json(411, { error: "length_required" });
  if (len > MAX_BODY) return json(413, { error: "file_too_large" });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json(400, { error: "bad_form" });
  }
  const file = form.get("file");
  const wallet = String(form.get("wallet") ?? "");
  const ts = String(form.get("ts") ?? "");
  const signature = String(form.get("signature") ?? "");

  // 1. Firma de la wallet (dirección y hora, máximo 5 minutos).
  const pubkey = base58Decode(wallet);
  const sig = base64Decode(signature);
  if (!pubkey || pubkey.length !== 32 || !sig || sig.length !== 64)
    return json(401, { error: "bad_signature" });
  const tsNum = Number(ts);
  if (!Number.isFinite(tsNum) || Math.abs(Date.now() - tsNum) > SIG_MAX_AGE_MS)
    return json(401, { error: "signature_expired" });
  const msg = new TextEncoder().encode(uploadMessage(wallet, ts));
  if (!(await verifySignature(pubkey, sig, msg)))
    return json(401, { error: "bad_signature" });

  // 4. Archivo: tamaño y tipo real (bytes mágicos, no la extensión).
  if (!(file instanceof File)) return json(400, { error: "missing_file" });
  if (file.size > MAX_BYTES) return json(413, { error: "file_too_large" });
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length > MAX_BYTES) return json(413, { error: "file_too_large" });
  const kind = sniff(bytes);
  if (!kind) return json(415, { error: "unsupported_type" });

  // 2 y 3. Límites en KV (falla cerrado si KV no responde).
  const iso = new Date().toISOString(); // YYYY-MM-DDTHH:...
  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  const kWallet = `w:${wallet}:${iso.slice(0, 13)}`;
  const kIp = `ip:${ip}:${iso.slice(0, 10)}`;
  const kMonth = `m:${iso.slice(0, 7)}`;
  const kTotal = "total_bytes";
  let counts: number[];
  try {
    const raw = await Promise.all(
      [kWallet, kIp, kMonth, kTotal].map((k) => env.LIMITS.get(k))
    );
    counts = raw.map((v) => Number(v ?? "0") || 0);
  } catch {
    return json(503, { error: "upload_unavailable" });
  }
  const [cWallet, cIp, cMonth, cTotal] = counts;
  if (cTotal + bytes.length > TOTAL_BYTES_CAP || cMonth >= PER_MONTH)
    return json(503, { error: "upload_unavailable" });
  if (cWallet >= PER_WALLET_HOUR || cIp >= PER_IP_DAY)
    return json(429, { error: "rate_limited" });

  // Se cuenta antes de escribir en R2: si algo falla, se cuenta de más, nunca de menos.
  try {
    await Promise.all([
      env.LIMITS.put(kWallet, String(cWallet + 1), { expirationTtl: 2 * 3600 }),
      env.LIMITS.put(kIp, String(cIp + 1), { expirationTtl: 2 * 86400 }),
      env.LIMITS.put(kMonth, String(cMonth + 1), { expirationTtl: 40 * 86400 }),
      env.LIMITS.put(kTotal, String(cTotal + bytes.length)),
    ]);
  } catch {
    return json(503, { error: "upload_unavailable" });
  }

  const id = `${crypto.randomUUID()}.${kind.ext}`;
  try {
    await env.IMAGES.put(`img/${id}`, bytes.slice().buffer, {
      httpMetadata: { contentType: kind.type },
    });
  } catch {
    return json(503, { error: "upload_unavailable" });
  }
  const origin = new URL(request.url).origin;
  return json(200, { url: `${origin}/api/image/${id}`, id });
}

export async function onRequest(): Promise<Response> {
  return json(405, { error: "method_not_allowed" });
}
