"use client";

import { Plus, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useCluster } from "../components/cluster-context";
import {
  CategoryBadge,
  CoverImage,
  ImagePickerField,
  NegotiableTermsFormFields,
  StatusBadge,
  parseTermsFormState,
  termsFormFromNegotiableTerms,
  useSigningPhase,
  type TermsFormState,
} from "../components/deal-ui";
import { NovateShell } from "../components/novate-shell";
import {
  PaymentButtonPanel,
  nonActivePaymentButtonReason,
} from "../components/payment-button-builder";
import {
  Button,
  Card,
  Chip,
  Field,
  InsetSurface,
  Select,
  SigningStatusBanner,
  Skeleton,
  Textarea,
  buttonVariants,
  signingPhaseLabel,
} from "../components/ui";
import { parseTransactionError } from "../lib/errors";
import { t, useLanguage } from "../lib/i18n";
import {
  DEAL_CATEGORIES,
  IS_MOCK_MODE,
  formatBpsPercent,
  formatDuration,
  formatUsdc,
  formulaLabel,
  useActiveIdentity,
  useNovateClient,
  useNovateDealsState,
  utf8ByteLength,
  type Deal,
  type DealCategory,
} from "../lib/novate";
import { useUploadWallet } from "../lib/upload/use-upload-wallet";

export default function MisPublicacionesPage() {
  const { deals, isLoading, error, refresh } = useNovateDealsState();
  const identity = useActiveIdentity();
  const uploadWallet = useUploadWallet();
  const client = useNovateClient();
  const { getExplorerUrl } = useCluster();
  const { lang } = useLanguage();
  const signing = useSigningPhase();

  const [editingDealId, setEditingDealId] = useState<string | null>(null);
  const [editDesc, setEditDesc] = useState("");
  const [editCat, setEditCat] = useState<DealCategory>(0);
  const [editImage, setEditImage] = useState("");
  const [editTerms, setEditTerms] = useState<TermsFormState | null>(null);
  const [confirmCloseId, setConfirmCloseId] = useState<string | null>(null);
  const [embedDealId, setEmbedDealId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [busyMode, setBusyMode] = useState<"edit" | "close" | null>(null);

  const myListings = useMemo(() => {
    if (!identity.address) return [];
    return deals.filter((d) => d.dev === identity.address);
  }, [deals, identity.address]);

  const startEdit = (deal: Deal) => {
    setEditingDealId(deal.id);
    setEditDesc(deal.description);
    setEditCat(deal.category);
    setEditImage(deal.imageUrl);
    setEditTerms(termsFormFromNegotiableTerms(deal));
    setConfirmCloseId(null);
  };

  const handleSaveEdit = async (deal: Deal) => {
    if (!identity.address || !editTerms) return;
    const parsed = parseTermsFormState(editTerms, lang);
    if (!parsed.terms || parsed.error) {
      toast.error(
        parsed.error ?? t(lang, "Invalid terms.", "Condiciones inválidas.")
      );
      return;
    }
    if (utf8ByteLength(editDesc.trim()) > 200) {
      toast.error(
        t(
          lang,
          "Description exceeds 200 bytes.",
          "La descripción supera los 200 bytes."
        )
      );
      return;
    }
    if (utf8ByteLength(editImage.trim()) > 200) {
      toast.error(
        t(
          lang,
          "Image URL exceeds 200 bytes.",
          "El link de la imagen supera los 200 bytes."
        )
      );
      return;
    }

    setBusyId(deal.id);
    setBusyMode("edit");
    try {
      const { deal: updated, signature } = await signing.run(() =>
        client.updateTerms(
          deal.id,
          {
            ...parsed.terms!,
            description: editDesc,
            category: editCat,
            imageUrl: editImage,
          },
          identity.address!
        )
      );
      setEditingDealId(null);
      toast.success(
        t(
          lang,
          `Listing updated to v${updated.termsVersion}.`,
          `Publicación actualizada a v${updated.termsVersion}.`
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
    } catch (err) {
      toast.error(parseTransactionError(err, lang));
    } finally {
      setBusyId(null);
      setBusyMode(null);
    }
  };

  const handleCloseDeal = async (deal: Deal) => {
    if (!identity.address) return;
    setBusyId(deal.id);
    setBusyMode("close");
    try {
      const { signature } = await signing.run(() =>
        client.closeDeal(deal.id, identity.address!)
      );
      setConfirmCloseId(null);
      if (editingDealId === deal.id) setEditingDealId(null);
      toast.success(
        t(
          lang,
          `"${deal.productName}" unpublished and account rent returned.`,
          `"${deal.productName}" despublicado y renta devuelta.`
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
    } catch (err) {
      toast.error(parseTransactionError(err, lang));
    } finally {
      setBusyId(null);
      setBusyMode(null);
    }
  };

  return (
    <NovateShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {t(lang, "My Listings", "Mis publicaciones")}
            </h1>
            <p className="text-sm text-muted-foreground sm:text-base">
              {t(
                lang,
                "Edit published terms, cover image, or description while Open (bumps version), or unpublish to recover rent.",
                "Editá condiciones, portada o descripción mientras esté Abierto (sube la versión), o despublicá para recuperar la renta."
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void refresh()}
            >
              <RefreshCw size={14} strokeWidth={2} aria-hidden="true" />
              <span>{t(lang, "Refresh", "Actualizar")}</span>
            </Button>
            <Link
              href="/publicar"
              className={buttonVariants({ variant: "primary", size: "md" })}
            >
              <Plus size={16} strokeWidth={2} aria-hidden="true" />
              <span>
                {t(lang, "Publish your project", "Publicar tu proyecto")}
              </span>
            </Link>
          </div>
        </div>

        {error != null && (
          <InsetSurface
            role="alert"
            className="border-status-danger-border bg-status-danger-bg text-sm font-medium text-status-danger-fg"
          >
            {parseTransactionError(error, lang)}
          </InsetSurface>
        )}

        {!identity.address ? (
          <Card className="p-10 text-center">
            <div className="mx-auto max-w-md space-y-2">
              <p className="font-display text-lg font-semibold text-foreground">
                {t(
                  lang,
                  "Connect your wallet to see your listings.",
                  "Conectá tu wallet para ver tus publicaciones."
                )}
              </p>
              <p className="text-sm text-muted-foreground">
                {t(
                  lang,
                  "Connecting your wallet is your login.",
                  "Conectar tu wallet es tu inicio de sesión."
                )}
              </p>
            </div>
          </Card>
        ) : isLoading && deals.length === 0 ? (
          <div className="space-y-4">
            <Skeleton className="h-52 w-full rounded-2xl" />
            <Skeleton className="h-52 w-full rounded-2xl" />
          </div>
        ) : myListings.length === 0 ? (
          <Card className="p-10 text-center">
            <div className="mx-auto max-w-md space-y-4">
              <p className="font-display text-lg font-semibold text-foreground">
                {t(
                  lang,
                  "You haven't published any projects yet",
                  "Todavía no publicaste ningún proyecto"
                )}
              </p>
              <div>
                <Link
                  href="/publicar"
                  className={buttonVariants({ variant: "primary", size: "md" })}
                >
                  {t(lang, "Publish your project", "Publicar tu proyecto")}
                </Link>
              </div>
            </div>
          </Card>
        ) : (
          <div className="space-y-4">
            {myListings.map((deal) => {
              const isEditing = editingDealId === deal.id && editTerms !== null;
              const isConfirmingClose = confirmCloseId === deal.id;
              const splitOpBps = 10_000 - deal.splitDevBps;
              const isDealBusy = busyId === deal.id;
              const editDescBytes = utf8ByteLength(editDesc.trim());

              return (
                <Card key={deal.id} className="overflow-hidden">
                  <div className="grid md:grid-cols-[260px_1fr]">
                    <div className="border-b border-border md:border-r md:border-b-0">
                      <CoverImage
                        src={deal.imageUrl}
                        alt={deal.productName}
                        size="card"
                        seed={deal.id}
                        category={deal.category}
                        lang={lang}
                      />
                    </div>

                    <div className="space-y-4 p-5 sm:p-6">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="font-display text-xl font-bold tracking-tight text-foreground">
                              {deal.productName}
                            </h2>
                            <StatusBadge status={deal.status} lang={lang} />
                            <CategoryBadge
                              category={deal.category}
                              lang={lang}
                            />
                            <Chip size="sm" className="tabular-nums">
                              v{deal.termsVersion}
                            </Chip>
                          </div>
                          {deal.description && (
                            <p className="text-sm leading-relaxed text-muted-foreground">
                              {deal.description}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-col items-start gap-1.5 sm:items-end">
                          <div className="flex flex-wrap gap-2">
                            <Link
                              href={`/acuerdo?id=${deal.id}`}
                              className={buttonVariants({
                                variant: "secondary",
                                size: "sm",
                              })}
                            >
                              {t(lang, "View detail", "Ver detalle")}
                            </Link>

                            {deal.status === "Active" ? (
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                onClick={() =>
                                  setEmbedDealId((prev) =>
                                    prev === deal.id ? null : deal.id
                                  )
                                }
                              >
                                {t(
                                  lang,
                                  "Copy payment button",
                                  "Copiar botón de pago"
                                )}
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                disabled
                                title={nonActivePaymentButtonReason(
                                  deal.status,
                                  lang
                                )}
                              >
                                {t(
                                  lang,
                                  "Copy payment button",
                                  "Copiar botón de pago"
                                )}
                              </Button>
                            )}

                            {deal.status === "Open" && !isEditing && (
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                disabled={busyId !== null}
                                onClick={() => startEdit(deal)}
                              >
                                {t(lang, "Edit listing", "Editar publicación")}
                              </Button>
                            )}

                            {deal.status === "Open" && !isConfirmingClose && (
                              <Button
                                type="button"
                                variant="outline-destructive"
                                size="sm"
                                disabled={busyId !== null}
                                onClick={() => setConfirmCloseId(deal.id)}
                              >
                                {t(lang, "Unpublish", "Despublicar")}
                              </Button>
                            )}
                          </div>

                          {deal.status !== "Active" && (
                            <p className="text-xs text-muted-foreground">
                              {nonActivePaymentButtonReason(deal.status, lang)}
                            </p>
                          )}
                        </div>
                      </div>

                      <InsetSurface className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                        <div>
                          <p className="text-muted-foreground">
                            {t(lang, "Net split", "Reparto")}
                          </p>
                          <p className="mt-0.5 font-semibold tabular-nums text-foreground">
                            {formatBpsPercent(deal.splitDevBps, lang)} dev /{" "}
                            {formatBpsPercent(splitOpBps, lang)} op.
                          </p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">
                            {t(lang, "Goal", "Meta")}
                          </p>
                          <p className="mt-0.5 font-semibold tabular-nums text-foreground">
                            {formatUsdc(deal.threshold, {
                              minDecimals: 0,
                              lang,
                            })}{" "}
                            USDC
                          </p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">
                            {t(lang, "Period / Streak", "Período / Racha")}
                          </p>
                          <p className="mt-0.5 font-semibold tabular-nums text-foreground">
                            {formatDuration(deal.periodSecs, lang)} ×{" "}
                            {deal.requiredStreak}
                          </p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">
                            {t(lang, "Buyout", "Compra")}
                          </p>
                          <p className="mt-0.5 truncate font-semibold text-foreground">
                            {formulaLabel(deal.priceFormula, lang)}
                          </p>
                        </div>
                      </InsetSurface>

                      {deal.status === "Active" && embedDealId === deal.id && (
                        <PaymentButtonPanel dealId={deal.id} lang={lang} />
                      )}

                      {isConfirmingClose && (
                        <InsetSurface className="space-y-3 border-status-danger-border bg-status-danger-bg text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <p className="max-w-xl font-medium text-status-danger-fg">
                              {t(
                                lang,
                                "Unpublishing closes the deal account and returns rent to you. Any open negotiations become expired so operators can close them.",
                                "Despublicar cierra la cuenta del acuerdo y te devuelve la renta. Las negociaciones abiertas quedan vencidas para que los operadores recuperen su renta."
                              )}
                            </p>
                            <div className="flex flex-wrap gap-2">
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                disabled={isDealBusy}
                                onClick={() => setConfirmCloseId(null)}
                              >
                                {t(lang, "Cancel", "Cancelar")}
                              </Button>
                              <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                loading={isDealBusy && busyMode === "close"}
                                loadingText={
                                  signingPhaseLabel(signing.phase, lang) ||
                                  t(lang, "Closing…", "Cerrando…")
                                }
                                disabled={busyId !== null}
                                onClick={() => void handleCloseDeal(deal)}
                              >
                                {t(
                                  lang,
                                  "Confirm unpublish",
                                  "Confirmar despublicar"
                                )}
                              </Button>
                            </div>
                          </div>
                          {isDealBusy && busyMode === "close" && (
                            <SigningStatusBanner
                              phase={signing.phase}
                              lang={lang}
                            />
                          )}
                        </InsetSurface>
                      )}

                      {isEditing && editTerms && (
                        <InsetSurface className="space-y-4 p-4 sm:p-5">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <h3 className="font-display text-base font-semibold text-foreground">
                              {t(
                                lang,
                                `Edit listing (will become v${deal.termsVersion + 1})`,
                                `Editar publicación (pasará a v${deal.termsVersion + 1})`
                              )}
                            </h3>
                            <span className="text-xs text-muted-foreground">
                              {t(
                                lang,
                                "Open negotiations are not modified.",
                                "No afecta a las negociaciones abiertas."
                              )}
                            </span>
                          </div>

                          <div className="grid gap-4 sm:grid-cols-2">
                            <Field label={t(lang, "Category", "Categoría")}>
                              {({ id, describedBy, invalid }) => (
                                <Select
                                  id={id}
                                  invalid={invalid}
                                  aria-describedby={describedBy}
                                  value={editCat}
                                  onChange={(e) =>
                                    setEditCat(
                                      Number(e.target.value) as DealCategory
                                    )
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
                              label={t(lang, "Description", "Descripción")}
                              labelAside={
                                <span
                                  className={
                                    editDescBytes > 200
                                      ? "font-semibold tabular-nums text-status-danger-fg"
                                      : "tabular-nums"
                                  }
                                >
                                  {editDescBytes} / 200 bytes
                                </span>
                              }
                              error={
                                editDescBytes > 200
                                  ? t(
                                      lang,
                                      "Description exceeds 200 bytes.",
                                      "La descripción supera los 200 bytes."
                                    )
                                  : undefined
                              }
                            >
                              {({ id, describedBy, invalid }) => (
                                <Textarea
                                  id={id}
                                  rows={2}
                                  invalid={invalid}
                                  aria-describedby={describedBy}
                                  value={editDesc}
                                  onChange={(e) => setEditDesc(e.target.value)}
                                />
                              )}
                            </Field>
                          </div>

                          <ImagePickerField
                            imageUrl={editImage}
                            onChange={setEditImage}
                            wallet={uploadWallet}
                            lang={lang}
                          />

                          <NegotiableTermsFormFields
                            value={editTerms}
                            onChange={setEditTerms}
                            lang={lang}
                            compact
                          />

                          {isDealBusy && busyMode === "edit" && (
                            <SigningStatusBanner
                              phase={signing.phase}
                              lang={lang}
                            />
                          )}

                          <div className="flex flex-wrap justify-end gap-2">
                            <Button
                              type="button"
                              variant="secondary"
                              size="md"
                              disabled={isDealBusy}
                              onClick={() => setEditingDealId(null)}
                            >
                              {t(lang, "Cancel", "Cancelar")}
                            </Button>
                            <Button
                              type="button"
                              variant="primary"
                              size="md"
                              loading={isDealBusy && busyMode === "edit"}
                              loadingText={
                                signingPhaseLabel(signing.phase, lang) ||
                                t(lang, "Saving…", "Guardando…")
                              }
                              disabled={busyId !== null}
                              onClick={() => void handleSaveEdit(deal)}
                            >
                              {t(
                                lang,
                                "Save new version",
                                "Guardar nueva versión"
                              )}
                            </Button>
                          </div>
                        </InsetSurface>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </NovateShell>
  );
}
