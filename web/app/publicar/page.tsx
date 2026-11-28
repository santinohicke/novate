"use client";

import { ArrowLeft } from "lucide-react";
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
  useSigningPhase,
} from "../components/deal-ui";
import { NovateShell } from "../components/novate-shell";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Field,
  Input,
  InsetSurface,
  Select,
  SigningStatusBanner,
  Textarea,
  buttonVariants,
  signingPhaseLabel,
} from "../components/ui";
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
import { safeExternalUrl } from "../lib/safe-url";
import { useUploadWallet } from "../lib/upload/use-upload-wallet";

export default function PublicarPage() {
  const router = useRouter();
  const identity = useActiveIdentity();
  const uploadWallet = useUploadWallet();
  const client = useNovateClient();
  const { getExplorerUrl } = useCluster();
  const { lang } = useLanguage();
  const signing = useSigningPhase();

  const [productName, setProductName] = useState("");
  const [productUrl, setProductUrl] = useState("");
  const [category, setCategory] = useState<DealCategory>(0);
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [mint, setMint] = useState(DEFAULT_USDC_MINT);
  const [termsState, setTermsState] = useState(defaultTermsFormState);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [touched, setTouched] = useState<{
    name?: boolean;
    url?: boolean;
    description?: boolean;
    mint?: boolean;
  }>({});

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

  const nameError =
    nameBytes > 32
      ? t(
          lang,
          "Product name exceeds 32 bytes.",
          "El nombre del producto supera los 32 bytes."
        )
      : (touched.name || submitAttempted) && nameBytes === 0
        ? t(lang, "Enter your product name.", "Ingresá el nombre del producto.")
        : undefined;

  const urlError =
    urlBytes > 128
      ? t(
          lang,
          "Product link exceeds 128 bytes.",
          "El link del producto supera los 128 bytes."
        )
      : (touched.url || submitAttempted) && urlBytes === 0
        ? t(lang, "Enter the product URL.", "Ingresá el link del producto.")
        : (touched.url || submitAttempted) && !safeExternalUrl(productUrl)
          ? t(
              lang,
              "Use a full https:// link.",
              "Usá un link completo que empiece con https://."
            )
          : undefined;

  const descError =
    descBytes > 200
      ? t(
          lang,
          "Description exceeds 200 bytes.",
          "La descripción supera los 200 bytes."
        )
      : (touched.description || submitAttempted) && descBytes === 0
        ? t(
            lang,
            "Write a short description (up to 200 bytes).",
            "Escribí una descripción corta (hasta 200 bytes)."
          )
        : undefined;

  const mintError =
    (touched.mint || submitAttempted) && mint.trim().length === 0
      ? t(
          lang,
          "Enter the payment token mint address.",
          "Ingresá la dirección mint del token de cobro."
        )
      : undefined;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitAttempted(true);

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

    if (nameBytes === 0 || nameBytes > 32) {
      document.getElementById("productName")?.focus();
      toast.error(
        nameError ??
          t(lang, "Check the product name.", "Revisá el nombre del producto.")
      );
      return;
    }

    if (urlBytes === 0 || urlBytes > 128 || !safeExternalUrl(productUrl)) {
      document.getElementById("productUrl")?.focus();
      toast.error(
        urlError ??
          t(lang, "Check the product link.", "Revisá el link del producto.")
      );
      return;
    }

    if (descBytes === 0 || descBytes > 200) {
      document.getElementById("description")?.focus();
      toast.error(
        descError ??
          t(
            lang,
            "Description must be between 1 and 200 bytes.",
            "La descripción debe tener entre 1 y 200 bytes."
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

    if (!parsedTerms.terms || parsedTerms.error) {
      toast.error(
        parsedTerms.error ??
          t(lang, "Check your terms.", "Revisá las condiciones.")
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const { deal, signature } = await signing.run(() =>
        client.createDeal(
          {
            productName,
            productUrl,
            description,
            category,
            imageUrl,
            mint,
            ...parsedTerms.terms!,
          },
          identity.address!
        )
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
          <div className="max-w-2xl space-y-1.5">
            <h1 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {t(lang, "Publish your side project", "Publicá tu proyecto")}
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              {t(
                lang,
                "Set your initial revenue-share and buyout terms. While Open, you can edit them anytime from My Listings or negotiate privately with operators.",
                "Definí las condiciones iniciales de reparto y compra. Mientras esté Abierto, podés editarlas cuando quieras desde Mis publicaciones o negociar en privado."
              )}
            </p>
          </div>
          <Link
            href="/explorar"
            className={buttonVariants({ variant: "secondary", size: "sm" })}
          >
            <ArrowLeft size={14} strokeWidth={2} aria-hidden="true" />
            <span>{t(lang, "Back to Explore", "Volver a Explorar")}</span>
          </Link>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="grid gap-6 lg:grid-cols-[1.4fr_1fr] lg:items-start"
        >
          <div className="space-y-6">
            {/* 1. Producto */}
            <Card>
              <CardHeader>
                <CardTitle>
                  {t(lang, "Product details", "Datos del producto")}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <Field
                  id="productName"
                  label={t(lang, "Product name", "Nombre del producto")}
                  labelAside={
                    <span
                      className={
                        nameBytes > 32
                          ? "font-semibold tabular-nums text-status-danger-fg"
                          : "tabular-nums"
                      }
                    >
                      {nameBytes} / 32 bytes
                    </span>
                  }
                  error={nameError}
                  required
                >
                  {({ id, describedBy, invalid }) => (
                    <Input
                      id={id}
                      type="text"
                      required
                      invalid={invalid}
                      aria-describedby={describedBy}
                      value={productName}
                      onChange={(e) => setProductName(e.target.value)}
                      onBlur={() =>
                        setTouched((prev) => ({ ...prev, name: true }))
                      }
                      placeholder={t(
                        lang,
                        "e.g. Solana Whale Alerts Bot",
                        "Ej. Bot de Alertas Telegram"
                      )}
                    />
                  )}
                </Field>

                <Field
                  id="productUrl"
                  label={t(lang, "Product link", "Link del producto")}
                  labelAside={
                    <span
                      className={
                        urlBytes > 128
                          ? "font-semibold tabular-nums text-status-danger-fg"
                          : "tabular-nums"
                      }
                    >
                      {urlBytes} / 128 bytes
                    </span>
                  }
                  hint={t(
                    lang,
                    "Website, App Store / Chrome Web Store, bot link, or docs. Source code stays private and is handed off off-chain upon signing.",
                    "Web, link de App Store / Chrome Web Store, bot o documentación. No se pide repo: el código se entrega off-chain al firmar."
                  )}
                  error={urlError}
                  required
                >
                  {({ id, describedBy, invalid }) => (
                    <Input
                      id={id}
                      type="url"
                      required
                      invalid={invalid}
                      aria-describedby={describedBy}
                      value={productUrl}
                      onChange={(e) => setProductUrl(e.target.value)}
                      onBlur={() =>
                        setTouched((prev) => ({ ...prev, url: true }))
                      }
                      placeholder="https://my-product.dev"
                    />
                  )}
                </Field>

                <Field
                  id="category"
                  label={t(lang, "Category", "Categoría")}
                  required
                >
                  {({ id, describedBy, invalid }) => (
                    <Select
                      id={id}
                      invalid={invalid}
                      aria-describedby={describedBy}
                      value={category}
                      onChange={(e) =>
                        setCategory(Number(e.target.value) as DealCategory)
                      }
                    >
                      {DEAL_CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {lang === "en" ? c.labelEn : c.labelEs}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>

                <Field
                  id="description"
                  label={t(lang, "Short description", "Descripción corta")}
                  labelAside={
                    <span
                      className={
                        descBytes > 200
                          ? "font-semibold tabular-nums text-status-danger-fg"
                          : "tabular-nums"
                      }
                    >
                      {descBytes} / 200 bytes
                    </span>
                  }
                  error={descError}
                  required
                >
                  {({ id, describedBy, invalid }) => (
                    <Textarea
                      id={id}
                      rows={3}
                      required
                      invalid={invalid}
                      aria-describedby={describedBy}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      onBlur={() =>
                        setTouched((prev) => ({ ...prev, description: true }))
                      }
                      placeholder={t(
                        lang,
                        "What does the product do, current traction or stack (up to 200 bytes)…",
                        "Qué hace el producto, tracción actual o stack (hasta 200 bytes)…"
                      )}
                    />
                  )}
                </Field>

                <ImagePickerField
                  imageUrl={imageUrl}
                  onChange={setImageUrl}
                  wallet={uploadWallet}
                  lang={lang}
                />
              </CardContent>
            </Card>

            {/* 2. Condiciones */}
            <Card>
              <CardHeader>
                <CardTitle>
                  {t(
                    lang,
                    "Split, goals & buyout formula",
                    "Reparto, metas y fórmula de compra"
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <NegotiableTermsFormFields
                  value={termsState}
                  onChange={setTermsState}
                  lang={lang}
                  advancedExtra={
                    <Field
                      id="mint"
                      label={t(
                        lang,
                        "Payment token mint (test USDC)",
                        "Mint del token de cobro (USDC de prueba)"
                      )}
                      hint={t(
                        lang,
                        "Defaults to the devnet test USDC mint.",
                        "Por defecto usa el mint de USDC de prueba en devnet."
                      )}
                      error={mintError}
                      required
                    >
                      {({ id, describedBy, invalid }) => (
                        <Input
                          id={id}
                          type="text"
                          mono
                          required
                          invalid={invalid}
                          aria-describedby={describedBy}
                          value={mint}
                          onChange={(e) => setMint(e.target.value)}
                          onBlur={() =>
                            setTouched((prev) => ({ ...prev, mint: true }))
                          }
                        />
                      )}
                    </Field>
                  }
                />
              </CardContent>
            </Card>
          </div>

          {/* Resumen fijo al costado en escritorio */}
          <aside className="lg:sticky lg:top-24">
            <Card>
              <CardHeader>
                <CardTitle>
                  {t(lang, "Publication summary", "Resumen de publicación")}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2 text-sm">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-muted-foreground">Dev wallet</span>
                    <span
                      className={
                        identity.address
                          ? "font-mono text-xs tabular-nums text-foreground"
                          : "text-xs text-muted-foreground"
                      }
                    >
                      {identity.address
                        ? ellipsify(identity.address, 4)
                        : t(lang, "Disconnected", "Sin conectar")}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-muted-foreground">
                      {t(lang, "Novate fee", "Comisión Novate")}
                    </span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {formatBpsPercent(DEFAULT_PLATFORM_FEE_BPS, lang)}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-muted-foreground">
                      {t(lang, "Net split", "Reparto neto")}
                    </span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {formatBpsPercent(splitDevBps, lang)} dev /{" "}
                      {formatBpsPercent(10_000 - splitDevBps, lang)}{" "}
                      {t(lang, "op.", "op.")}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-muted-foreground">
                      {t(
                        lang,
                        "Buyout unlocks after",
                        "Compra habilitada tras"
                      )}
                    </span>
                    <span className="font-semibold tabular-nums text-foreground">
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
                  <InsetSurface className="border-status-waiting-border bg-status-waiting-bg text-xs font-medium text-status-waiting-fg">
                    {t(
                      lang,
                      "Connecting your wallet is your login — connect top-right to publish.",
                      "Conectar tu wallet es tu inicio de sesión: conectala arriba a la derecha para publicar."
                    )}
                  </InsetSurface>
                )}

                <SigningStatusBanner phase={signing.phase} lang={lang} />

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={isSubmitting}
                  loadingText={
                    signingPhaseLabel(signing.phase, lang) ||
                    t(lang, "Publishing…", "Publicando…")
                  }
                  disabled={isSubmitting || !identity.address}
                  className="w-full"
                >
                  {t(lang, "Publish project", "Publicar proyecto")}
                </Button>
              </CardContent>
            </Card>
          </aside>
        </form>
      </div>
    </NovateShell>
  );
}
