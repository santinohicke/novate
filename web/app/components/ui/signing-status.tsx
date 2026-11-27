"use client";

import { Loader2, Wallet } from "lucide-react";
import { t } from "../../lib/i18n";
import type { AppLang } from "../../lib/novate";

export type SigningPhase = "idle" | "awaiting_signature" | "confirming";

/** Devuelve el texto de estado para botones y avisos durante una firma en Solana. */
export function signingPhaseLabel(phase: SigningPhase, lang: AppLang): string {
  if (phase === "awaiting_signature") {
    return t(
      lang,
      "Waiting for wallet signature…",
      "Esperando la firma de tu wallet…"
    );
  }
  if (phase === "confirming") {
    return t(lang, "Confirming on Solana…", "Confirmando en Solana…");
  }
  return "";
}

/** Aviso accesible en vivo que acompaña botones deshabilitados mientras se firma o confirma. */
export function SigningStatusBanner({
  phase,
  lang,
  className = "",
}: {
  phase: SigningPhase;
  lang: AppLang;
  className?: string;
}) {
  if (phase === "idle") {
    // Región en vivo siempre montada para que los lectores de pantalla anuncien el cambio de fase.
    return <div role="status" aria-live="polite" className="sr-only" />;
  }

  const isWaiting = phase === "awaiting_signature";

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-center gap-2.5 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm font-medium text-foreground ${className}`}
    >
      {isWaiting ? (
        <Wallet
          size={16}
          strokeWidth={1.9}
          aria-hidden="true"
          className="shrink-0 text-accent-ink"
        />
      ) : (
        <Loader2
          size={16}
          strokeWidth={2}
          aria-hidden="true"
          className="shrink-0 animate-spin text-accent-ink motion-reduce:animate-none"
        />
      )}
      <span>{signingPhaseLabel(phase, lang)}</span>
    </div>
  );
}
