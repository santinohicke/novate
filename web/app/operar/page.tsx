"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { toast } from "sonner";
import { useCluster } from "../components/cluster-context";
import { FormulaBreakdown, StatusBadge } from "../components/deal-ui";
import { NovateShell } from "../components/novate-shell";
import { parseTransactionError } from "../lib/errors";
import { ellipsify } from "../lib/explorer";
import {
  IS_MOCK_MODE,
  formatBpsPercent,
  formatDuration,
  formatUsdc,
  useActiveIdentity,
  useNovateClient,
  useNovateDealsState,
} from "../lib/novate";

function OperateContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const highlightedId = searchParams.get("dest");

  const { deals, isLoading, error, refresh } = useNovateDealsState();
  const identity = useActiveIdentity();
  const client = useNovateClient();
  const { getExplorerUrl } = useCluster();
  const [acceptingId, setAcceptingId] = useState<string | null>(null);

  const openDeals = useMemo(
    () => deals.filter((d) => d.status === "Open"),
    [deals]
  );

  const handleAccept = async (id: string) => {
    if (!identity.address) {
      toast.error("Conectá tu wallet para aceptar el acuerdo.");
      return;
    }

    setAcceptingId(id);
    try {
      const { deal, signature } = await client.acceptDeal(
        id,
        identity.address
      );
      toast.success(`Acuerdo "${deal.productName}" aceptado. Ya está Activo.`, {
        description: !IS_MOCK_MODE ? (
          <a
            href={getExplorerUrl(`/tx/${signature}`)}
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            Ver transacción en Explorer
          </a>
        ) : undefined,
      });
      router.push(`/acuerdo?id=${deal.id}`);
    } catch (err) {
      toast.error(parseTransactionError(err));
    } finally {
      setAcceptingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Pantalla del Operador
          </p>
          <h1 className="mt-1 text-2xl font-black tracking-tight md:text-3xl">
            Acuerdos abiertos para operar
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            El primer operador que acepta un acuerdo abierto queda como titular
            de la licencia de operación. Las reglas quedan fijadas on-chain y
            nadie puede cambiarlas.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void refresh()}
            className="cursor-pointer rounded-xl border border-border-low bg-card px-3.5 py-2 text-xs font-semibold transition hover:bg-cream"
          >
            Actualizar
          </button>
          <Link
            href="/"
            className="rounded-xl border border-border-low bg-card px-3.5 py-2 text-xs font-semibold transition hover:bg-cream"
          >
            Volver al panel
          </Link>
        </div>
      </div>

      {error != null && (
        <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-xs text-destructive">
          No se pudieron cargar los acuerdos: {parseTransactionError(error)}
        </div>
      )}

      {isLoading && deals.length === 0 ? (
        <div className="rounded-2xl border border-border-low bg-card p-10 text-center text-sm text-muted">
          Cargando acuerdos abiertos...
        </div>
      ) : openDeals.length === 0 ? (
        <div className="space-y-3 rounded-2xl border border-border-low bg-card p-10 text-center">
          <p className="text-base font-bold">
            No hay acuerdos abiertos en este momento.
          </p>
          <p className="text-xs text-muted">
            Podés publicar uno desde la vista del Dev.
          </p>
          <div>
            <Link
              href="/crear"
              className="inline-block rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
            >
              Publicar acuerdo
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {openDeals.map((deal) => {
            const isHighlighted = deal.id === highlightedId;
            const isSameAsDev =
              identity.address != null && identity.address === deal.dev;
            const splitOpBps = 10_000 - deal.splitDevBps;

            return (
              <section
                key={deal.id}
                className={`space-y-5 rounded-2xl border bg-card p-6 transition ${
                  isHighlighted
                    ? "border-primary/60 ring-2 ring-primary/15"
                    : "border-border-low"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="text-xl font-bold tracking-tight">
                        {deal.productName}
                      </h2>
                      <StatusBadge status={deal.status} />
                    </div>
                    <a
                      href={deal.productUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-block text-xs text-muted underline underline-offset-2 hover:text-foreground"
                    >
                      {deal.productUrl}
                    </a>
                    <p className="mt-1 font-mono text-xs text-muted">
                      Dev creador: {ellipsify(deal.dev, 6)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      href={`/acuerdo?id=${deal.id}`}
                      className="rounded-xl border border-border-low bg-cream/50 px-3.5 py-2.5 text-xs font-semibold transition hover:bg-cream"
                    >
                      Ver detalle
                    </Link>
                    <button
                      type="button"
                      disabled={acceptingId === deal.id || !identity.address}
                      onClick={() => handleAccept(deal.id)}
                      className="cursor-pointer rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground shadow-xs transition hover:bg-primary/90 disabled:pointer-events-none disabled:opacity-50"
                    >
                      {acceptingId === deal.id
                        ? "Aceptando..."
                        : !identity.address
                          ? "Conectá wallet para aceptar"
                          : "Aceptar acuerdo y tomar licencia"}
                    </button>
                  </div>
                </div>

                <div className="grid gap-3 rounded-xl border border-border-low bg-cream/35 p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <p className="text-muted">Tu parte del neto</p>
                    <p className="mt-0.5 text-sm font-bold text-sky-600 dark:text-sky-400">
                      {formatBpsPercent(splitOpBps)} operador
                    </p>
                    <p className="text-[11px] text-muted">
                      ({formatBpsPercent(deal.splitDevBps)} dev ·{" "}
                      {formatBpsPercent(deal.platformFeeBps)} Novate)
                    </p>
                  </div>
                  <div>
                    <p className="text-muted">Meta por período</p>
                    <p className="mt-0.5 font-mono text-sm font-bold">
                      {formatUsdc(deal.threshold)} USDC
                    </p>
                    <p className="text-[11px] text-muted">
                      Cada {formatDuration(deal.periodSecs)}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted">Racha para compra</p>
                    <p className="mt-0.5 text-sm font-bold">
                      {deal.requiredStreak} períodos seguidos
                    </p>
                    <p className="text-[11px] text-muted">
                      Una vez habilitada, no se bloquea
                    </p>
                  </div>
                  <div>
                    <p className="text-muted">Plazo sin ventas</p>
                    <p className="mt-0.5 text-sm font-bold">
                      {formatDuration(deal.inactivitySecs)}
                    </p>
                    <p className="text-[11px] text-muted">
                      Si vence, cualquiera puede revertir
                    </p>
                  </div>
                </div>

                <FormulaBreakdown formula={deal.priceFormula} />

                {isSameAsDev && (
                  <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-700 dark:text-amber-300">
                    Aviso: tu wallet coincide con la del Dev creador. Podés
                    aceptarlo igual para probar, o cambiar de wallet para usar
                    otra cuenta como Operador.
                  </p>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function OperatePage() {
  return (
    <NovateShell>
      <Suspense
        fallback={
          <div className="rounded-2xl border border-border-low bg-card p-8 text-sm text-muted">
            Cargando acuerdos abiertos...
          </div>
        }
      >
        <OperateContent />
      </Suspense>
    </NovateShell>
  );
}
