// GET /api/image/<id>: única forma de leer una imagen (el bucket es privado).
// Caché inmutable: el navegador y la red de Cloudflare no vuelven a pedirla a R2.
import { type Ctx, IMAGE_ID_RE, json } from "../../_lib/shared";

const IMMUTABLE = "public, max-age=31536000, immutable";

type EdgeCache = {
  match(req: Request): Promise<Response | undefined>;
  put(req: Request, res: Response): Promise<void>;
};

export async function onRequestGet({
  request,
  env,
  params,
}: Ctx<"id">): Promise<Response> {
  const id = String(params.id ?? "");
  if (!IMAGE_ID_RE.test(id)) return json(404, { error: "not_found" });

  const cache = (globalThis as unknown as { caches?: { default?: EdgeCache } })
    .caches?.default;
  // Sin query string: `?cb=123` no puede saltear la caché y forzar lecturas a R2.
  const keyUrl = new URL(request.url);
  keyUrl.search = "";
  const cacheKey = new Request(keyUrl.toString(), { method: "GET" });
  if (cache) {
    const hit = await cache.match(cacheKey).catch(() => undefined);
    if (hit) return hit;
  }

  let obj;
  try {
    obj = await env.IMAGES.get(`img/${id}`);
  } catch {
    return json(503, { error: "unavailable" });
  }
  if (!obj) return json(404, { error: "not_found" });

  const res = new Response(obj.body, {
    headers: {
      "content-type":
        obj.httpMetadata?.contentType ?? "application/octet-stream",
      "cache-control": IMMUTABLE,
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'",
    },
  });
  if (cache) await cache.put(cacheKey, res.clone()).catch(() => undefined);
  return res;
}

export async function onRequest(): Promise<Response> {
  return json(405, { error: "method_not_allowed" });
}
