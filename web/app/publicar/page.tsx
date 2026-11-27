"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useCluster } from "../components/cluster-context";
import {
  ImagePickerField,
  NegotiableTermsFormFields,
  SplitBreakdownCard,
  defaultTermsFormState,
  parseTermsFormState,
} from "../components/deal-ui";
import { NovateShell } from "../components/novate-shell";
import { useUploadWallet } from "../lib/upload/use-upload-wallet";
import { parseTransactionError } from "../lib/errors";
import { ellipsify } from "../lib/explorer";
import { t, useLanguage } from "../lib/i18n";
import {
  DEAL_CATEGORIES,
  DEFAULT_PLATFORM_FEE_BPS,
  DEFAULT_USDC_MINT,
  IS_MOCK_MODE,
  USDC_UNIT,
  calculatePaymentSplit,
  formatBpsPercent,
  formatUsdc,
  useActiveIdentity,
  useNovateClient,
  utf8ByteLength,
  type DealCategory,
} from "../lib/novate";

export default function PublicarPage() {
  const router = useRouter();
  const identity = useActiveIdentity();
  const uploadWallet = useUploadWallet();
  const client = useNovateClient();
  const { getExplorerUrl } = useCluster();
  const { lang } = useLanguage();

  const [productName, setProductName] = useState("");
  const [productUrl, setProductUrl] = useState("");
  const [category, setCategory] = useState<DealCategory>(0);
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [mint, setMint] = useState(DEFAULT_USDC_MINT);
  const [termsState, setTermsState] = useState(defaultTermsFormState);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const nameBytes = utf8ByteLength(productName.trim());
  const urlBytes = utf8ByteLength(productUrl.trim());
  const descBytes = utf8ByteLength(description.trim());
  const imageBytes = utf8ByteLength(imageUrl.trim());
  const splitDevBps = Math.round(termsState.splitDevPercent * 100);

  const sampleSplit = useMemo(
    () =>
      calculatePaymentSplit(
        100n * USDC_UNIT,
        DEFAULT_PLATFORM_FEE_BPS,
        splitDevBps
      ),
    [splitDevBps]
  );

  const parsedTerms = parseTermsFormState(termsState, lang);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!identity.address) {
      toast.error(
        t(
          lang,
          "Connect your wallet to publish your project.",
          "Conectá tu wallet para publicar tu proyecto."
        )
      );
      return;
    }

    if (!parsedTerms.terms || parsedTerms.error) {
      toast.error(
        parsedTerms.error ??
          t(lang, "Check your terms.", "Revisá las condiciones.")
      );
      return;
    }

    if (descBytes > 200) {
      toast.error(
        t(
          lang,
          "Description exceeds 200 bytes.",
          "La descripción supera los 200 bytes."
        )
      );
      return;
    }

    if (imageBytes > 200) {
      toast.error(
        t(
          lang,
          "Image URL exceeds 200 bytes.",
          "El link de la imagen supera los 200 bytes."
        )
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const { deal, signature } = await client.createDeal(
        {
          productName,
          productUrl,
          description,
          category,
          imageUrl,
          mint,
          ...parsedTerms.terms,
        },
        identity.address
      );
      toast.success(
        t(
          lang,
          `Project "${deal.productName}" published.`,
          `Proyecto "${deal.productName}" publicado.`
        ),
        {
          description: !IS_MOCK_MODE ? (
            <a
              href={getExplorerUrl(`/tx/${signature}`)}
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              {t(lang, "Verify on Solana", "Verificar en Solana")}
            </a>
          ) : undefined,
        }
      );
      router.push(`/acuerdo?id=${deal.id}`);
    } catch (err) {
      toast.error(parseTransactionError(err, lang));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <NovateShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              {t(lang, "Publish Project", "Publicar Proyecto")}
            </p>
            <h1 className="mt-1 text-2xl font-black tracking-tight md:text-3xl">
              {t(lang, "Publish your side project", "Publicá tu proyecto")}
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-muted">
              {t(
                lang,
                "Set your initial revenue-share and buyout terms. While Open, you can edit them anytime from My Listings or negotiate privately with operators.",
                "Definí las condiciones iniciales de reparto y compra. Mientras esté Abierto, podés editarlas cuando quieras desde Mis publicaciones o negociar en privado."
              )}
            </p>
          </div>
          <Link
            href="/explorar"
            className="rounded-xl border border-border-low bg-card px-3.5 py-2 text-xs font-semibold transition hover:bg-cream"
          >
            ← {t(lang, "Back to Explore", "Volver a Explorar")}
          </Link>
        </div>

        <form
          onSubmit={handleSubmit}
          className="grid gap-6 lg:grid-cols-[1.4fr_1fr]"
        >
          <div className="space-y-6">
            {/* 1. Product */}
            <section className="space-y-4 rounded-2xl border border-border-low bg-card p-5">
              <h2 className="text-sm font-bold uppercase tracking-wide text-muted">
                1. {t(lang, "Product details", "Datos del producto")}
              </h2>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="productName" className="font-semibold">
                    {t(lang, "Product name", "Nombre del producto")}
                  </label>
                  <span
                    className={
                      nameBytes > 32
                        ? "font-semibold text-destructive"
                        : "text-muted"
                    }
                  >
                    {nameBytes} / 32 bytes
                  </span>
                </div>
                <input
                  id="productName"
                  type="text"
                  required
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder={t(
                    lang,
                    "e.g. Solana Whale Alerts Bot",
                    "Ej. Bot de Alertas Telegram"
                  )}
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm outline-none transition focus:border-foreground"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="productUrl" className="font-semibold">
                    {t(lang, "Product link", "Link del producto")}
                  </label>
                  <span
                    className={
                      urlBytes > 128
                        ? "font-semibold text-destructive"
                        : "text-muted"
                    }
                  >
                    {urlBytes} / 128 bytes
                  </span>
                </div>
                <input
                  id="productUrl"
                  type="url"
                  required
                  value={productUrl}
                  onChange={(e) => setProductUrl(e.target.value)}
                  placeholder="https://my-product.dev"
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm outline-none transition focus:border-foreground"
                />
                <p className="text-[11px] text-muted">
                  {t(
                    lang,
                    "Website, App Store / Chrome Web Store, bot link, or docs. Source code stays private and is handed off off-chain upon signing.",
                    "Web, link de App Store / Chrome Web Store, bot o documentación. No se pide repo: el código se entrega off-chain al firmar."
                  )}
                </p>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="category" className="block text-xs font-semibold">
                  {t(lang, "Category", "Categoría")}
                </label>
                <select
                  id="category"
                  value={category}
                  onChange={(e) =>
                    setCategory(Number(e.target.value) as DealCategory)
                  }
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm outline-none transition focus:border-foreground"
                >
                  {DEAL_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {lang === "en" ? c.labelEn : c.labelEs}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="description" className="font-semibold">
                    {t(lang, "Short description", "Descripción corta")}
                  </label>
                  <span
                    className={
                      descBytes > 200
                        ? "font-semibold text-destructive"
                        : "text-muted"
                    }
                  >
                    {descBytes} / 200 bytes
                  </span>
                </div>
                <textarea
                  id="description"
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={t(
                    lang,
                    "What does the product do, current traction or stack (up to 200 bytes)...",
                    "Qué hace el producto, tracción actual o stack (hasta 200 bytes)..."
                  )}
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm outline-none transition focus:border-foreground"
                />
              </div>

              <ImagePickerField
                imageUrl={imageUrl}
                onChange={setImageUrl}
                wallet={uploadWallet}
                lang={lang}
              />

              <div className="space-y-1.5">
                <label htmlFor="mint" className="block text-xs font-semibold">
                  {t(lang, "Payment token mint (test USDC)", "Mint del token de cobro (USDC de prueba)")}
                </label>
                <input
                  id="mint"
                  type="text"
                  required
                  value={mint}
                  onChange={(e) => setMint(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 font-mono text-xs outline-none transition focus:border-foreground"
                />
              </div>
            </section>

            {/* 2. Terms */}
            <section className="space-y-4 rounded-2xl border border-border-low bg-card p-5">
              <h2 className="text-sm font-bold uppercase tracking-wide text-muted">
                2. {t(lang, "Split, goals & buyout formula", "Reparto, metas y fórmula de compra")}
              </h2>

              <NegotiableTermsFormFields
                value={termsState}
                onChange={setTermsState}
                lang={lang}
              />
            </section>
          </div>

          {/* Sidebar summary */}
          <aside className="space-y-5">
            <div className="sticky top-6 space-y-5">
              <div className="space-y-4 rounded-2xl border border-border-low bg-card p-5">
                <h2 className="text-sm font-bold uppercase tracking-wide text-muted">
                  {t(lang, "Publication summary", "Resumen de publicación")}
                </h2>

                <div className="space-y-2 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-muted">Dev wallet</span>
                    <span className="font-mono font-medium">
                      {identity.address
                        ? ellipsify(identity.address, 4)
                        : t(lang, "Disconnected", "Sin conectar")}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted">
                      {t(lang, "Novate fee", "Comisión Novate")}
                    </span>
                    <span className="font-mono font-semibold">
                      {formatBpsPercent(DEFAULT_PLATFORM_FEE_BPS, lang)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted">
                      {t(lang, "Net split", "Reparto neto")}
                    </span>
                    <span className="font-mono font-semibold">
                      {formatBpsPercent(splitDevBps, lang)} dev /{" "}
                      {formatBpsPercent(10_000 - splitDevBps, lang)}{" "}
                      {t(lang, "op.", "op.")}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted">
                      {t(lang, "Buyout unlocks after", "Compra habilitada tras")}
                    </span>
                    <span className="font-semibold">
                      {termsState.requiredStreak || "—"}{" "}
                      {t(lang, "periods ≥", "períodos ≥")}{" "}
                      {parsedTerms.terms
                        ? `${formatUsdc(parsedTerms.terms.threshold, { lang })} USDC`
                        : "—"}
                    </span>
                  </div>
                </div>

                <SplitBreakdownCard
                  split={sampleSplit}
                  platformFeeBps={DEFAULT_PLATFORM_FEE_BPS}
                  splitDevBps={splitDevBps}
                  title={t(
                    lang,
                    "100 USDC payment simulation",
                    "Simulación de un cobro de 100 USDC"
                  )}
                  lang={lang}
                />

                {!identity.address && (
                  <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
                    {t(
                      lang,
                      "Connecting your wallet is your login — connect top-right to publish.",
                      "Conectar tu wallet es tu inicio de sesión: conectala arriba a la derecha para publicar."
                    )}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={
                    isSubmitting ||
                    Boolean(parsedTerms.error) ||
                    nameBytes > 32 ||
                    urlBytes > 128 ||
                    descBytes > 200 ||
                    imageBytes > 200 ||
                    !identity.address
                  }
                  className="w-full cursor-pointer rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground shadow-xs transition hover:bg-primary/90 disabled:pointer-events-none disabled:opacity-50"
                >
                  {isSubmitting
                    ? t(lang, "Publishing...", "Publicando...")
                    : t(lang, "Publish project", "Publicar proyecto")}
                </button>
              </div>
            </div>
          </aside>
        </form>
      </div>
    </NovateShell>
  );
}
