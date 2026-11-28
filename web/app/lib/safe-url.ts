/**
 * Links y portadas vienen de datos on-chain que cualquiera puede escribir, así que el front
 * solo los muestra si son seguros: https sin credenciales (y, para portadas, rutas del mismo sitio).
 * React 19 ya bloquea `javascript:` en href, pero acá se corta antes y para cualquier esquema.
 */

/** Devuelve la URL normalizada si es `https://` sin usuario ni contraseña; si no, `null`. */
export function safeExternalUrl(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (
    parsed.protocol !== "https:" ||
    !parsed.hostname ||
    parsed.username ||
    parsed.password
  )
    return null;
  return parsed.toString();
}

/** Portada: `https://` o una ruta del mismo sitio (`/api/image/...`, `/demo/...`). Si no, cadena vacía. */
export function safeImageUrl(raw: string | null | undefined): string {
  const trimmed = raw?.trim() ?? "";
  if (
    trimmed.startsWith("/") &&
    !trimmed.startsWith("//") &&
    !trimmed.includes("\\")
  )
    return trimmed;
  return safeExternalUrl(trimmed) ?? "";
}
