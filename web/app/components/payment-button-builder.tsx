"use client";

import { Check, Copy } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { buildPaymentButtonHtml } from "../lib/checkout-params";
import { t } from "../lib/i18n";
import type { AppLang, DealStatus } from "../lib/novate";
import { Button, Field, Input, InsetSurface } from "./ui";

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
    <InsetSurface className="space-y-4 p-4 sm:p-5">
      <div>
        <h3 className="font-display text-base font-semibold text-foreground">
          {t(lang, "Embeddable payment button", "Botón de pago embebible")}
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {t(
            lang,
            "Pure HTML link with inline styles (no JavaScript) for your website.",
            "Fragmento de HTML puro con estilos en línea (sin JavaScript) para pegar en tu web."
          )}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={t(
            lang,
            "Fixed amount in USDC (optional)",
            "Monto fijo en USDC (opcional)"
          )}
          hint={t(
            lang,
            "If set, checkout locks this amount so customers cannot edit it.",
            "Si se completa, el checkout lo carga fijo y no editable."
          )}
          error={
            generated.amountInvalid
              ? t(
                  lang,
                  "Invalid amount (must be > 0 with up to 6 decimals) — omitted from link.",
                  "Monto inválido (debe ser > 0 con hasta 6 decimales) — se omite del link."
                )
              : undefined
          }
        >
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              type="text"
              inputMode="decimal"
              invalid={invalid}
              aria-describedby={describedBy}
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder={t(lang, "e.g. 29 or 9.99", "ej. 29 o 9.99")}
              className="tabular-nums"
            />
          )}
        </Field>

        <Field
          label={t(lang, "Return URL (optional)", "URL de regreso (opcional)")}
          hint={t(
            lang,
            "After paying, customers see a button back to this URL with ?novate_tx=...",
            "Al confirmar el pago, el cliente ve un botón para volver con ?novate_tx=..."
          )}
          error={
            generated.returnInvalid
              ? t(
                  lang,
                  "Only https:// or http://localhost URLs are accepted — omitted from link.",
                  "Solo se aceptan URLs https:// o http://localhost — se omite del link."
                )
              : undefined
          }
        >
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              type="url"
              invalid={invalid}
              aria-describedby={describedBy}
              value={returnInput}
              onChange={(e) => setReturnInput(e.target.value)}
              placeholder="https://yoursite.com/thanks"
            />
          )}
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-[auto_1fr] sm:items-center">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-muted-foreground">
            {t(lang, "Preview", "Vista previa")}
          </p>
          <div className="flex min-h-16 items-center justify-center rounded-xl border border-border bg-card px-5 py-3">
            <a
              href={generated.checkoutUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block rounded-[10px] bg-foreground px-5 py-3 font-sans text-sm font-semibold leading-[1.2] text-background no-underline transition-opacity duration-150 hover:opacity-90 motion-reduce:transition-none"
            >
              {generated.label}
            </a>
          </div>
        </div>

        <div className="min-w-0 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-muted-foreground">
              {t(lang, "HTML code", "Código HTML")}
            </p>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => void handleCopy()}
            >
              {copied ? (
                <Check size={14} strokeWidth={2} aria-hidden="true" />
              ) : (
                <Copy size={14} strokeWidth={2} aria-hidden="true" />
              )}
              <span>
                {copied
                  ? t(lang, "HTML copied", "HTML copiado")
                  : t(lang, "Copy HTML", "Copiar HTML")}
              </span>
            </Button>
          </div>
          <pre className="overflow-x-auto rounded-xl border border-border bg-card p-3 font-mono text-xs leading-relaxed text-foreground">
            <code>{generated.html}</code>
          </pre>
        </div>
      </div>
    </InsetSurface>
  );
}
