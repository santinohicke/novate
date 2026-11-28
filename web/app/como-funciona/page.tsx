"use client";

import { AlertTriangle, ArrowRight } from "lucide-react";
import Link from "next/link";
import { NovateShell } from "../components/novate-shell";
import {
  buttonVariants,
  Card,
  CardContent,
  Chip,
  InsetSurface,
} from "../components/ui";
import { t, useLanguage } from "../lib/i18n";

export default function ComoFuncionaPage() {
  const { lang } = useLanguage();

  const steps = [
    {
      num: "01",
      title: t(lang, "Publish (Open)", "Publicar (Abierto)"),
      body: t(
        lang,
        "The dev creates an on-chain deal with product name, URL, category, description, optional cover image, revenue split, period goal, required streak, buyout formula, and inactivity window. While Open, the dev can edit terms (bumping version) or unpublish to recover rent.",
        "El dev crea un acuerdo on-chain con nombre, URL, categoría, descripción, portada opcional, reparto, meta por período, racha requerida, fórmula de compra y plazo sin ventas. Mientras está Abierto, puede editar condiciones (sube la versión) o despublicar para recuperar la renta."
      ),
    },
    {
      num: "02",
      title: t(lang, "Negotiate (private, optional)", "Negociar (privado, opcional)"),
      body: t(
        lang,
        "Operators can sign published terms directly or open a private terms-only negotiation (no chat). Dev and operator exchange counter-offers without altering the public listing; only the two parties see it on the web.",
        "Un operador puede firmar lo publicado tal cual o abrir una negociación privada de solo condiciones (sin chat). Dev y operador intercambian contraofertas sin cambiar la publicación; en la web solo la ven las dos partes."
      ),
    },
    {
      num: "03",
      title: t(lang, "Sign (Active)", "Firmar (Activo)"),
      body: t(
        lang,
        "When an operator signs the current published version or either side accepts the latest negotiation offer, the deal moves to Active. The rules are locked on-chain and cannot be changed.",
        "Cuando un operador firma la versión publicada vigente o una parte acepta la última oferta de la negociación, el acuerdo pasa a Activo. Las reglas quedan fijas on-chain y nadie puede cambiarlas."
      ),
    },
    {
      num: "04",
      title: t(
        lang,
        "Collect with automatic split",
        "Cobrar con división automática"
      ),
      body: t(
        lang,
        "Customers pay in USDC via the checkout link or embedded payment button. In the same transaction, Novate takes a 3% platform fee and transfers the remaining 97% net directly to the dev and operator wallets. The program never holds funds.",
        "Los clientes pagan en USDC desde el checkout o el botón de pago embebido. En la misma transacción, Novate cobra el 3% de comisión y transfiere el 97% neto directo a las wallets del dev y del operador. El program nunca retiene fondos."
      ),
    },
    {
      num: "05",
      title: t(lang, "Streak & periods", "Racha y períodos"),
      body: t(
        lang,
        "Each fixed period closes lazily on the next interaction. Reaching the period revenue goal increments the streak by 1; missing it resets the streak to 0.",
        "Cada período fijo se cierra perezosamente en la siguiente interacción. Si lo facturado alcanza la meta, la racha suma 1; si no, vuelve a 0."
      ),
    },
    {
      num: "06",
      title: t(
        lang,
        "Buyout (Bought)",
        "Compra (Comprado)"
      ),
      body: t(
        lang,
        "Once the streak reaches the required count, buyout is permanently unlocked and the price is fixed. The operator buys the business outright with one payment. If they don't pay, the program collects it anyway: their share of every checkout payment goes to the dev until the price is covered (forced buyout). In Bought state, Novate's intervention ends.",
        "Cuando la racha llega a la cantidad requerida, la compra queda habilitada para siempre y se fija el precio. El operador compra el negocio con un solo pago. Si no paga, el program cobra igual: su parte de cada cobro va al dev hasta cubrir el precio (compra forzosa). En Comprado termina la intervención de Novate."
      ),
    },
    {
      num: "07",
      title: t(
        lang,
        "Inactivity revert (Reverted)",
        "Reversión por falta de ventas (Revertido)"
      ),
      body: t(
        lang,
        "If buyout is not unlocked yet and no payment arrives within the inactivity window, any wallet can trigger a revert. The deal moves to Reverted, the operator loses the license, and the project returns to the dev.",
        "Si la compra todavía no está habilitada y pasa el plazo sin cobros, cualquiera puede ejecutar la reversión. El acuerdo pasa a Revertido, el operador pierde la licencia y el proyecto vuelve al dev."
      ),
    },
  ];

  const faqs = [
    {
      q: t(
        lang,
        "Who can see my negotiations?",
        "¿Quién ve mis negociaciones?"
      ),
      a: t(
        lang,
        "On Novate's web app, each private negotiation is only displayed to the two wallets involved (the dev and that operator) — never in Explore or to anyone else. Because Solana accounts are public, anyone inspecting the blockchain directly can read raw account data, but only the two parties can counter-offer, accept, or close it.",
        "En la web de Novate, cada negociación privada solo se muestra a las dos wallets involucradas (el dev y ese operador) — nunca en Explorar ni a terceros. Como las cuentas de Solana son públicas, quien inspeccione la blockchain directo puede leer los datos, pero solo las dos partes pueden contraofertar, aceptar o cerrarla."
      ),
    },
    {
      q: t(
        lang,
        "What happens if there are no sales?",
        "¿Qué pasa si no hay ventas?"
      ),
      a: t(
        lang,
        "If the agreed inactivity window passes without any payment (since acceptance or the last payment) and buyout has not been unlocked yet, anyone can execute the revert instruction. The deal becomes Reverted, the operator loses the operating license, and the product returns to the dev.",
        "Si pasa el plazo máximo sin ventas (desde la firma o desde el último cobro) y la compra todavía no está habilitada, cualquier wallet puede ejecutar la reversión. El acuerdo pasa a Revertido, el operador pierde la licencia y el producto vuelve al dev."
      ),
    },
    {
      q: t(
        lang,
        "Can I change what I published?",
        "¿Puedo cambiar lo publicado?"
      ),
      a: t(
        lang,
        "Yes, as long as the deal is still Open. From My Listings you can edit the split, goal, streak, durations, buyout formula, description, category, and cover image — each edit increments the version number so operators cannot accidentally sign old terms — or unpublish to recover rent. Once signed (Active), terms are immutable on-chain.",
        "Sí, mientras el acuerdo siga Abierto. Desde Mis publicaciones podés editar reparto, meta, racha, plazos, fórmula de compra, descripción, categoría y portada — cada edición sube la versión para que nadie firme condiciones viejas sin verlas — o despublicar para recuperar la renta. Una vez firmado (Activo), las reglas no cambian más."
      ),
    },
    {
      q: t(
        lang,
        "Does Novate charge a fee?",
        "¿Cobra comisión Novate?"
      ),
      a: t(
        lang,
        "Yes, a fixed 3% platform fee (300 bps) on every USDC checkout payment (before splitting the remaining 97% net between dev and operator) and on the remaining balance paid in a buyout transaction. Publishing, editing, negotiating, and reverting carry no Novate fee beyond Solana network transaction fees and refundable account rent.",
        "Sí, una comisión fija del 3% de plataforma (300 bps) sobre cada cobro en USDC (antes de repartir el 97% neto entre dev y operador) y sobre el saldo pagado en una compra. Publicar, editar, negociar y revertir no tienen comisión de Novate (solo el costo mínimo de red y renta reembolsable de Solana)."
      ),
    },
  ];

  return (
    <NovateShell>
      <div className="mx-auto max-w-4xl space-y-10">
        {/* Intro + aviso de devnet */}
        <section className="space-y-5">
          <div className="space-y-3">
            <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">
              {t(lang, "How Novate works", "Cómo funciona Novate")}
            </h1>
            <p className="max-w-2xl text-base leading-relaxed text-muted-foreground">
              {t(
                lang,
                "On-chain revenue-share agreements with a buyout option for side projects. A dev delegates operations to a growth operator, and the Solana program enforces every split, streak, buyout, and revert.",
                "Acuerdos de revenue-share con opción de compra que se ejecutan solos en Solana: un dev cede la operación de su side project a un operador, y el program divide cada cobro, habilita la compra por metas o devuelve el proyecto si no hay ventas."
              )}
            </p>
          </div>

          <div className="flex items-start gap-3 rounded-2xl border border-status-waiting-border bg-status-waiting-bg p-4 text-sm leading-relaxed text-status-waiting-fg">
            <AlertTriangle
              size={18}
              strokeWidth={2}
              aria-hidden="true"
              className="mt-0.5 shrink-0"
            />
            <p>
              <strong className="font-semibold">
                {t(
                  lang,
                  "Solana Devnet · Test USDC only — not real money.",
                  "Solana Devnet · Solo USDC de prueba — no es plata real."
                )}
              </strong>{" "}
              {t(
                lang,
                "This hackathon deployment runs on Solana Devnet with test tokens. Code, domains, and external accounts are handed over off-chain when an agreement is signed.",
                "Este despliegue de hackathon corre en Solana Devnet con tokens de prueba. La entrega del código, dominio y cuentas del producto se coordina off-chain al firmar el acuerdo."
              )}
            </p>
          </div>

          <InsetSurface className="p-4 text-sm leading-relaxed">
            <strong className="font-semibold text-foreground">
              {t(
                lang,
                "Connecting your wallet is your login.",
                "Conectar la wallet es tu login."
              )}
            </strong>{" "}
            <span className="text-muted-foreground">
              {t(
                lang,
                "There are no emails or passwords. Connect a Wallet Standard Solana wallet top-right to publish, negotiate, sign, or pay — the same wallet can be Dev on your own projects and Operator on others.",
                "No hay usuario ni contraseña. Conectá tu wallet de Solana arriba a la derecha para publicar, negociar, firmar o pagar: la misma wallet puede ser Dev en tus proyectos y Operador en otros."
              )}
            </span>
          </InsetSurface>
        </section>

        {/* Roles */}
        <section
          aria-labelledby="how-roles-heading"
          className="space-y-4"
        >
          <h2
            id="how-roles-heading"
            className="font-display text-2xl font-semibold tracking-tight"
          >
            {t(lang, "Two roles, one contract", "Dos roles, un acuerdo")}
          </h2>

          <div className="grid gap-5 md:grid-cols-2">
            <Card>
              <CardContent className="space-y-3 pt-6">
                <Chip>Dev</Chip>
                <h3 className="font-display text-xl font-semibold">
                  {t(lang, "Built the product", "Creó el producto")}
                </h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {t(
                    lang,
                    "Publishes the project with revenue split, period goal, streak requirement, and buyout formula. Negotiates privately with interested operators, embeds the payment button, earns passive USDC from every sale, and receives the buyout price if unlocked and purchased.",
                    "Publica su proyecto con el reparto, la meta por período, la racha y la fórmula de compra. Negocia en privado con operadores interesados, pega el botón de pago en su web, cobra su porcentaje de cada venta en USDC y recibe el precio de compra si el operador alcanza la meta."
                  )}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-3 pt-6">
                <Chip>{t(lang, "Operator", "Operador")}</Chip>
                <h3 className="font-display text-xl font-semibold">
                  {t(lang, "Grows & sells it", "Lo hace crecer y vende")}
                </h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {t(
                    lang,
                    "Explores available projects and either signs published terms or proposes custom terms privately. Operates and markets the product without writing code, earns their share of every USDC payment, and proves it's profitable before buying: hitting consecutive period goals unlocks the option to buy full ownership.",
                    "Explora proyectos disponibles y firma lo publicado o propone condiciones en privado. Opera y vende el producto sin programar, cobra su porcentaje de cada venta en USDC y comprueba que rinde antes de comprarlo: cumplir la racha de metas habilita la compra del negocio."
                  )}
                </p>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* Ciclo completo */}
        <section
          aria-labelledby="how-lifecycle-heading"
          className="space-y-4"
        >
          <h2
            id="how-lifecycle-heading"
            className="font-display text-2xl font-semibold tracking-tight"
          >
            {t(lang, "Full lifecycle", "Ciclo completo")}
          </h2>

          <Card>
            <ol className="divide-y divide-border">
              {steps.map((step) => (
                <li key={step.num} className="flex gap-4 p-5 sm:gap-5">
                  <span className="shrink-0 font-display text-sm font-semibold tabular-nums text-accent-ink">
                    {step.num}
                  </span>
                  <div className="space-y-1">
                    <h3 className="font-display text-base font-semibold text-foreground">
                      {step.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {step.body}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </section>

        {/* Preguntas frecuentes */}
        <section aria-labelledby="how-faq-heading" className="space-y-4">
          <h2
            id="how-faq-heading"
            className="font-display text-2xl font-semibold tracking-tight"
          >
            {t(lang, "Frequently asked questions", "Preguntas frecuentes")}
          </h2>

          <Card>
            <div className="divide-y divide-border">
              {faqs.map((item) => (
                <div key={item.q} className="space-y-1.5 p-5">
                  <h3 className="font-display text-base font-semibold text-foreground">
                    {item.q}
                  </h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {item.a}
                  </p>
                </div>
              ))}
            </div>
          </Card>
        </section>

        {/* CTAs */}
        <Card className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm font-medium text-muted-foreground">
              {t(
                lang,
                "Ready to try it on Devnet?",
                "¿Listo para probarlo en Devnet?"
              )}
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/explorar"
                className={buttonVariants({ variant: "secondary", size: "md" })}
              >
                {t(lang, "Explore projects", "Explorar proyectos")}
              </Link>
              <Link
                href="/publicar"
                className={buttonVariants({ variant: "primary", size: "md" })}
              >
                <span>
                  {t(lang, "Publish your project", "Publicar tu proyecto")}
                </span>
                <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </Card>
      </div>
    </NovateShell>
  );
}
