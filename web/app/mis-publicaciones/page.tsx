"use client";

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
  type TermsFormState,
} from "../components/deal-ui";
import { NovateShell } from "../components/novate-shell";
import {
  PaymentButtonPanel,
  nonActivePaymentButtonReason,
} from "../components/payment-button-builder";
import { useUploadWallet } from "../lib/upload/use-upload-wallet";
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

export default function MisPublicacionesPage() {
  const { deals, isLoading, error, refresh } = useNovateDealsState();
  const identity = useActiveIdentity();
  const uploadWallet = useUploadWallet();
  const client = useNovateClient();
  const { getExplorerUrl } = useCluster();
  const { lang } = useLanguage();

  const [editingDealId, setEditingDealId] = useState<string | null>(null);
  const [editDesc, setEditDesc] = useState("");
  const [editCat, setEditCat] = useState<DealCategory>(0);
  const [editImage, setEditImage] = useState("");
  const [editTerms, setEditTerms] = useState<TermsFormState | null>(null);
  const [confirmCloseId, setConfirmCloseId] = useState<string | null>(null);
  const [embedDealId, setEmbedDealId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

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
      toast.error(parsed.error ?? t(lang, "Invalid terms.", "Condiciones inválidas."));
      return;
    }
    if (utf8ByteLength(editDesc.trim()) > 200) {
      toast.error(t(lang, "Description exceeds 200 bytes.", "La descripción supera los 200 bytes."));
      return;
    }
    if (utf8ByteLength(editImage.trim()) > 200) {
      toast.error(t(lang, "Image URL exceeds 200 bytes.", "El link de la imagen supera los 200 bytes."));
      return;
    }

    setBusyId(deal.id);
    try {
      const { deal: updated, signature } = await client.updateTerms(
        deal.id,
        {
          ...parsed.terms,
          description: editDesc,
          category: editCat,
          imageUrl: editImage,
        },
        identity.address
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
    }
  };

  const handleCloseDeal = async (deal: Deal) => {
    if (!identity.address) return;
    setBusyId(deal.id);
    try {
      const { signature } = await client.closeDeal(deal.id, identity.address);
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
    }
  };

  return (
    <NovateShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              {t(lang, "Dev Dashboard", "Panel Dev")}
            </p>
            <h1 className="mt-1 text-2xl font-black tracking-tight md:text-3xl">
              {t(lang, "My Listings", "Mis publicaciones")}
            </h1>
            <p className="mt-1 text-sm text-muted">
              {t(
                lang,
                "Edit published terms, cover image, or description while Open (bumps version), or unpublish to recover rent.",
                "Editá condiciones, portada o descripción mientras esté Abierto (sube la versión), o despublicá para recuperar la renta."
              )}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void refresh()}
              className="cursor-pointer rounded-xl border border-border-low bg-card px-3.5 py-2 text-xs font-semibold transition hover:bg-cream"
            >
              {t(lang, "Refresh", "Actualizar")}
            </button>
            <Link
              href="/publicar"
              className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition hover:bg-primary/90"
            >
              + {t(lang, "Publish your project", "Publicar tu proyecto")}
            </Link>
          </div>
        </div>

        {error != null && (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-xs text-destructive">
            {parseTransactionError(error, lang)}
          </div>
        )}

        {!identity.address ? (
          <div className="space-y-3 rounded-2xl border border-border-low bg-card p-10 text-center">
            <p className="text-sm font-semibold">
              {t(
                lang,
                "Connect your wallet to see your listings.",
                "Conectá tu wallet para ver tus publicaciones."
              )}
            </p>
            <p className="text-xs text-muted">
              {t(
                lang,
                "Connecting your wallet is your login.",
                "Conectar tu wallet es tu inicio de sesión."
              )}
            </p>
          </div>
        ) : isLoading && deals.length === 0 ? (
          <div className="rounded-2xl border border-border-low bg-card p-10 text-center text-sm text-muted">
            {t(lang, "Loading your listings...", "Cargando tus publicaciones...")}
          </div>
        ) : myListings.length === 0 ? (
          <div className="space-y-4 rounded-2xl border border-border-low bg-card p-10 text-center">
            <p className="text-base font-bold">
              {t(
                lang,
                "You haven't published any projects yet",
                "Todavía no publicaste ningún proyecto"
              )}
            </p>
            <div>
              <Link
                href="/publicar"
                className="inline-block rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground transition hover:bg-primary/90"
              >
                {t(lang, "Publish your project", "Publicar tu proyecto")}
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {myListings.map((deal) => {
              const isEditing = editingDealId === deal.id && editTerms !== null;
              const isConfirmingClose = confirmCloseId === deal.id;
              const splitOpBps = 10_000 - deal.splitDevBps;

              return (
                <section
                  key={deal.id}
                  className="overflow-hidden rounded-2xl border border-border-low bg-card"
                >
                  <div className="grid md:grid-cols-[240px_1fr]">
                    <CoverImage
                      src={deal.imageUrl}
                      alt={deal.productName}
                      size="card"
                    />

                    <div className="space-y-4 p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-lg font-bold tracking-tight">
                              {deal.productName}
                            </h2>
                            <StatusBadge status={deal.status} lang={lang} />
                            <CategoryBadge category={deal.category} lang={lang} />
                            <span className="rounded-md border border-border-low bg-cream/60 px-2 py-0.5 font-mono text-[11px] font-semibold">
                              v{deal.termsVersion}
                            </span>
                          </div>
                          <p className="text-xs text-muted">{deal.description}</p>
                        </div>

                        <div className="flex flex-col items-end gap-1.5">
                          <div className="flex flex-wrap gap-2">
                            <Link
                              href={`/acuerdo?id=${deal.id}`}
                              className="rounded-xl border border-border-low bg-cream/60 px-3 py-2 text-xs font-semibold transition hover:bg-cream"
                            >
                              {t(lang, "View detail", "Ver detalle")}
                            </Link>
                            {deal.status === "Active" ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setEmbedDealId((prev) =>
                                    prev === deal.id ? null : deal.id
                                  )
                                }
                                className="cursor-pointer rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition hover:bg-primary/90"
                              >
                                {t(
                                  lang,
                                  "Copy payment button",
                                  "Copiar botón de pago"
                                )}
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled
                                title={nonActivePaymentButtonReason(
                                  deal.status,
                                  lang
                                )}
                                className="cursor-not-allowed rounded-xl border border-border-low bg-cream/40 px-3 py-2 text-xs font-semibold text-muted opacity-60"
                              >
                                {t(
                                  lang,
                                  "Copy payment button",
                                  "Copiar botón de pago"
                                )}
                              </button>
                            )}
                            {deal.status === "Open" && !isEditing && (
                              <button
                                type="button"
                                onClick={() => startEdit(deal)}
                                className="cursor-pointer rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition hover:bg-primary/90"
                              >
                                {t(lang, "Edit listing", "Editar publicación")}
                              </button>
                            )}
                            {deal.status === "Open" && !isConfirmingClose && (
                              <button
                                type="button"
                                onClick={() => setConfirmCloseId(deal.id)}
                                className="cursor-pointer rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive transition hover:bg-destructive/20"
                              >
                                {t(lang, "Unpublish", "Despublicar")}
                              </button>
                            )}
                          </div>
                          {deal.status !== "Active" && (
                            <p className="text-[11px] text-muted">
                              {nonActivePaymentButtonReason(deal.status, lang)}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3 rounded-xl border border-border-low bg-cream/35 p-3 text-xs sm:grid-cols-4">
                        <div>
                          <p className="text-muted">
                            {t(lang, "Net split", "Reparto")}
                          </p>
                          <p className="font-semibold">
                            {formatBpsPercent(deal.splitDevBps, lang)} dev /{" "}
                            {formatBpsPercent(splitOpBps, lang)} op.
                          </p>
                        </div>
                        <div>
                          <p className="text-muted">
                            {t(lang, "Goal", "Meta")}
                          </p>
                          <p className="font-mono font-semibold">
                            {formatUsdc(deal.threshold, { minDecimals: 0, lang })} USDC
                          </p>
                        </div>
                        <div>
                          <p className="text-muted">
                            {t(lang, "Period / Streak", "Período / Racha")}
                          </p>
                          <p className="font-semibold">
                            {formatDuration(deal.periodSecs, lang)} ×{" "}
                            {deal.requiredStreak}
                          </p>
                        </div>
                        <div>
                          <p className="text-muted">
                            {t(lang, "Buyout", "Compra")}
                          </p>
                          <p className="truncate font-semibold">
                            {formulaLabel(deal.priceFormula, lang)}
                          </p>
                        </div>
                      </div>

                      {deal.status === "Active" && embedDealId === deal.id && (
                        <PaymentButtonPanel dealId={deal.id} lang={lang} />
                      )}

                      {isConfirmingClose && (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-3.5 text-xs">
                          <p className="text-destructive">
                            {t(
                              lang,
                              "Unpublishing closes the deal account and returns rent to you. Any open negotiations become expired so operators can close them.",
                              "Despublicar cierra la cuenta del acuerdo y te devuelve la renta. Las negociaciones abiertas quedan vencidas para que los operadores recuperen su renta."
                            )}
                          </p>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setConfirmCloseId(null)}
                              className="cursor-pointer rounded-lg border border-border-low bg-card px-3 py-1.5 font-semibold"
                            >
                              {t(lang, "Cancel", "Cancelar")}
                            </button>
                            <button
                              type="button"
                              disabled={busyId === deal.id}
                              onClick={() => void handleCloseDeal(deal)}
                              className="cursor-pointer rounded-lg bg-destructive px-3 py-1.5 font-semibold text-white disabled:opacity-50"
                            >
                              {busyId === deal.id
                                ? t(lang, "Closing...", "Cerrando...")
                                : t(lang, "Confirm unpublish", "Confirmar despublicar")}
                            </button>
                          </div>
                        </div>
                      )}

                      {isEditing && editTerms && (
                        <div className="space-y-4 rounded-xl border border-border bg-background/70 p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-xs font-bold uppercase tracking-wide text-muted">
                              {t(
                                lang,
                                `Edit listing (will become v${deal.termsVersion + 1})`,
                                `Editar publicación (pasará a v${deal.termsVersion + 1})`
                              )}
                            </h3>
                            <span className="text-[11px] text-muted">
                              {t(
                                lang,
                                "Open negotiations are not modified.",
                                "No afecta a las negociaciones abiertas."
                              )}
                            </span>
                          </div>

                          <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-1.5">
                              <label className="block text-xs font-semibold">
                                {t(lang, "Category", "Categoría")}
                              </label>
                              <select
                                value={editCat}
                                onChange={(e) =>
                                  setEditCat(Number(e.target.value) as DealCategory)
                                }
                                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
                              >
                                {DEAL_CATEGORIES.map((c) => (
                                  <option key={c.value} value={c.value}>
                                    {lang === "en" ? c.labelEn : c.labelEs}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="space-y-1.5">
                              <div className="flex justify-between text-xs">
                                <label className="font-semibold">
                                  {t(lang, "Description", "Descripción")}
                                </label>
                                <span
                                  className={
                                    utf8ByteLength(editDesc.trim()) > 200
                                      ? "font-semibold text-destructive"
                                      : "text-muted"
                                  }
                                >
                                  {utf8ByteLength(editDesc.trim())} / 200 B
                                </span>
                              </div>
                              <textarea
                                rows={2}
                                value={editDesc}
                                onChange={(e) => setEditDesc(e.target.value)}
                                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
                              />
                            </div>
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

                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingDealId(null)}
                              className="cursor-pointer rounded-xl border border-border-low bg-card px-4 py-2 text-xs font-semibold"
                            >
                              {t(lang, "Cancel", "Cancelar")}
                            </button>
                            <button
                              type="button"
                              disabled={busyId === deal.id}
                              onClick={() => void handleSaveEdit(deal)}
                              className="cursor-pointer rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                            >
                              {busyId === deal.id
                                ? t(lang, "Saving...", "Guardando...")
                                : t(lang, "Save new version", "Guardar nueva versión")}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </NovateShell>
  );
}
