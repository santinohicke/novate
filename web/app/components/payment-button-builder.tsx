"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { buildPaymentButtonHtml } from "../lib/checkout-params";
import { t } from "../lib/i18n";
import type { AppLang, DealStatus } from "../lib/novate";

export function nonActivePaymentButtonReason(
  status: DealStatus,
  lang: AppLang
): string {
  if (status === "Open") {
    return t(
      lang,
      "Available once the deal is signed",
      "Disponible cuando el acuerdo esté firmado"
    );
  }
  return t(
    lang,
    "Only available while the deal is Active",
    "Solo disponible cuando el acuerdo está Activo"
  );
}

export function PaymentButtonPanel({
  dealId,
  lang,
}: {
  dealId: string;
  lang: AppLang;
}) {
  const [amountInput, setAmountInput] = useState("");
  const [returnInput, setReturnInput] = useState("");
  const [copied, setCopied] = useState(false);

  const generated = useMemo(
    () =>
      buildPaymentButtonHtml({
        dealId,
        lang,
        amount: amountInput,
        returnUrl: returnInput,
      }),
    [dealId, lang, amountInput, returnInput]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(generated.html);
      setCopied(true);
      toast.success(
        t(lang, "HTML snippet copied", "Código HTML copiado")
      );
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(
        t(
          lang,
          "Could not copy to clipboard.",
          "No se pudo copiar al portapapeles."
        )
      );
    }
  };

  return (
    <div className="space-y-4 rounded-xl border border-border bg-background/70 p-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wide text-muted">
            {t(lang, "Embeddable payment button", "Botón de pago embebible")}
          </h3>
          <p className="mt-0.5 text-muted">
            {t(
              lang,
              "Pure HTML link with inline styles (no JavaScript) for your website.",
              "Fragmento de HTML puro con estilos en línea (sin JavaScript) para pegar en tu web."
            )}
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label className="block font-semibold">
            {t(
              lang,
              "Fixed amount in USDC (optional)",
              "Monto fijo en USDC (opcional)"
            )}
          </label>
          <input
            type="text"
            inputMode="decimal"
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            placeholder={t(lang, "e.g. 29 or 9.99", "ej. 29 o 9.99")}
            className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono text-xs outline-none transition focus:border-foreground"
          />
          {generated.amountInvalid ? (
            <p className="text-[11px] text-destructive">
              {t(
                lang,
                "Invalid amount (must be > 0 with up to 6 decimals) — omitted from link.",
                "Monto inválido (debe ser > 0 con hasta 6 decimales) — se omite del link."
              )}
            </p>
          ) : (
            <p className="text-[11px] text-muted">
              {t(
                lang,
                "If set, checkout locks this amount so customers cannot edit it.",
                "Si se completa, el checkout lo carga fijo y no editable."
              )}
            </p>
          )}
        </div>

        <div className="space-y-1">
          <label className="block font-semibold">
            {t(lang, "Return URL (optional)", "URL de regreso (opcional)")}
          </label>
          <input
            type="url"
            value={returnInput}
            onChange={(e) => setReturnInput(e.target.value)}
            placeholder="https://yoursite.com/thanks"
            className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono text-xs outline-none transition focus:border-foreground"
          />
          {generated.returnInvalid ? (
            <p className="text-[11px] text-destructive">
              {t(
                lang,
                "Only https:// or http://localhost URLs are accepted — omitted from link.",
                "Solo se aceptan URLs https:// o http://localhost — se omite del link."
              )}
            </p>
          ) : (
            <p className="text-[11px] text-muted">
              {t(
                lang,
                "After paying, customers see a button back to this URL with ?novate_tx=...",
                "Al confirmar el pago, el cliente ve un botón para volver con ?novate_tx=..."
              )}
            </p>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-[auto_1fr] sm:items-center">
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
            {t(lang, "Preview", "Vista previa")}
          </p>
          <div className="flex min-h-14 items-center justify-center rounded-xl border border-border-low bg-cream/40 px-4 py-3">
            <a
              href={generated.checkoutUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: "inline-block",
                padding: "12px 20px",
                background: "#171717",
                color: "#fafafa",
                fontFamily: "system-ui,-apple-system,sans-serif",
                fontSize: "14px",
                fontWeight: 600,
                lineHeight: 1.2,
                textDecoration: "none",
                borderRadius: "10px",
              }}
            >
              {generated.label}
            </a>
          </div>
        </div>

        <div className="min-w-0 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              {t(lang, "HTML code", "Código HTML")}
            </p>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="cursor-pointer rounded-lg bg-primary px-3 py-1 text-[11px] font-semibold text-primary-foreground transition hover:bg-primary/90"
            >
              {copied
                ? t(lang, "HTML copied", "HTML copiado")
                : t(lang, "Copy HTML", "Copiar HTML")}
            </button>
          </div>
          <pre className="overflow-x-auto rounded-xl border border-border-low bg-card p-3 font-mono text-[11px] leading-relaxed text-foreground">
            <code>{generated.html}</code>
          </pre>
        </div>
      </div>
    </div>
  );
}
