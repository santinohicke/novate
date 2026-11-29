# Novate

[English](README.md) · **Español**

**Acuerdos de revenue-share con opción de compra que se ejecutan solos, para micro-SaaS que cobran en USDC sobre Solana.**

> Proyecto de la Dev3pack Global Hackathon 2026 · Equipo EdUCA (Buenos Aires, Argentina)

https://github.com/user-attachments/assets/f3d01d4b-7362-4cff-b423-496e4377dcd9

- **Video de la demo (2:16):** subtitulado en español arriba; versión original en inglés en https://youtu.be/D5NabyqE2Bg
- **App:** https://novate.pages.dev (Solana **devnet**, USDC de prueba: sin plata real)
- **Program ID (devnet):** `3myHP2rjN2DF4LjSmuW84nJCTCgLHXeYGJkWg3HtNKbv` · [ver en Solana Explorer](https://explorer.solana.com/address/3myHP2rjN2DF4LjSmuW84nJCTCgLHXeYGJkWg3HtNKbv?cluster=devnet)
- **Revisión de seguridad:** [SECURITY.md](SECURITY.md) (en inglés)

## El problema
Miles de side projects de desarrolladores están terminados, tienen dominio y algunos usuarios, y facturan entre $0 y $300 por mes. Mueren porque el dev no tiene tiempo para hacer marketing y ventas.
Del otro lado hay gente de growth y ventas que podría hacerlos crecer, pero no sabe programar ni mantener software, y comprar un proyecto a ciegas es una apuesta: quiere comprobar que rinde antes de pagarlo. Novate les permite probar antes de comprar.

## La solución
Novate convierte el producto en un **acuerdo on-chain** entre el dev y un operador:

1. El dev **publica** su producto (link, categoría, descripción y portada) con sus condiciones: porcentaje de reparto, meta mensual, plazo sin ventas y el precio de compra (fijo, por niveles de ingreso o un múltiplo del ingreso mensual). Mientras nadie lo tomó, puede **editar** la publicación o despublicarla.
2. Un operador **firma lo publicado** (indicando la versión que vio) o abre una **negociación privada** con el dev: oferta contra oferta, solo condiciones, hasta que una parte acepta la última oferta de la otra. Al aceptar, recibe la **licencia de operación** on-chain y las reglas quedan fijas.
3. Cada cobro del producto entra en USDC por el checkout de Novate, y el program **lo divide en el momento**: la parte del dev, la del operador y una comisión chica de la plataforma (3%).
4. Si el operador supera la meta durante los períodos seguidos pactados, **se habilita la compra** al precio pactado y el operador **compra el negocio con un solo pago** (`buyout`). Si no paga, el program cobra igual: **la parte del operador de cada cobro va al dev hasta cubrir el precio** (compra forzosa). En los dos casos, al completarse el negocio es del operador y Novate sale del medio.
5. Si pasa el plazo sin ninguna venta **antes** de habilitarse la compra, **la licencia vuelve al dev** (cualquiera puede ejecutar la reversión).
6. El dev y el operador siempre son wallets distintas.

Nadie tiene que confiar en nadie: las reglas son código público y verificable.

## Cómo funciona

```mermaid
flowchart LR
    A[El dev publica<br/>create_deal] -->|edita mientras está abierto| A2[update_terms<br/>versión + 1]
    A2 --> B
    A --> B{Operador}
    B -->|acepta la versión publicada| D[Acuerdo activo<br/>accept_deal]
    B -->|negociación privada| N[open_negotiation]
    N <-->|counter_offer| N
    N -->|accept_negotiation| D
    A -->|despublica| X[close_deal<br/>el alquiler vuelve al dev]
    D --> P[El cliente paga en USDC<br/>pay]
    P -->|división en el momento| S[3% plataforma · dev · operador]
    S --> P
    P -->|meta cumplida N períodos seguidos| U[Compra habilitada]
    U -->|el operador paga el precio de una,<br/>o su parte lo va cubriendo| F[Comprado<br/>buyout o compra forzosa]
    D -->|sin ventas dentro del plazo,<br/>compra no habilitada| R[Revertido<br/>revert: la licencia vuelve al dev]
```

- **Períodos** que se cierran solos en el siguiente `pay`, `buyout` o `revert`: sin crons ni procesos off-chain.
- **Racha:** cada período en que el ingreso alcanza la meta suma uno; un período que no la alcanza la vuelve a 0. Cuando la racha llega a `required_streak`, la compra se habilita y ya no se vuelve a bloquear.
- **Precio de compra** pactado antes de aceptar y fijado al habilitarse la compra: `Fixed` (fijo), `Tiered` (hasta 5 tramos de ingreso `[min, max)`) o `Multiple` del ingreso mensual (promedio de los períodos de la racha que la habilitó).

## Por qué Solana
- **Los pagos son el producto.** Cada venta se divide en tres en una sola transacción por una fracción de centavo, lo que sirve incluso para una suscripción de $5. En una red con comisiones de un dólar el modelo no funciona.
- **USDC nativo** como token SPL, con CPIs `transfer_checked` directo del cliente a cada destinatario.
- **Finalidad rápida**, así el checkout se siente como un pago normal.
- **Reglas públicas y verificables:** el acuerdo es un program que cualquiera puede leer, no una promesa de una plataforma. Ese es el punto: un dev y un operador que no se conocen pueden trabajar juntos sin confiar el uno en el otro.

## Arquitectura

### Cuentas on-chain
| Cuenta | Seeds de la PDA | Guarda |
|---|---|---|
| `Deal` | `["deal", dev, deal_id (u64 LE)]` | partes, condiciones (reparto, meta, racha, período, plazo sin ventas, fórmula de precio), publicación (nombre, URL, categoría, descripción, URL de la portada), `terms_version`, slot de creación, estado (`Open`, `Active`, `Bought`, `Reverted`), avance de períodos y de la compra |
| `Negotiation` | `["negotiation", deal, operator]` | oferta privada entre un operador y el dev: últimas condiciones ofrecidas, quién las ofreció y el slot de creación del acuerdo al que pertenece |

**No hay bóveda**: el program nunca retiene tokens. Cada cobro va directo de la cuenta de token del cliente a la plataforma, al dev y al operador.

### Instrucciones del program
| Instrucción | Firma | Qué hace |
|---|---|---|
| `create_deal` | dev | Publica un acuerdo (`Open`) con sus condiciones y datos de publicación. |
| `update_terms` | dev | Edita un acuerdo `Open`; sube `terms_version`. |
| `close_deal` | dev | Despublica un acuerdo `Open` y le devuelve el alquiler al dev. |
| `accept_deal` | operador | Acepta las condiciones publicadas; falla si `terms_version` cambió desde que el operador las vio. El acuerdo pasa a `Active`. |
| `open_negotiation` | operador | Abre una negociación privada con una primera oferta. |
| `counter_offer` | dev u operador | Reemplaza la oferta; solo la parte a la que le toca, mientras el acuerdo siga `Open` y sea el mismo en el que se abrió la negociación. |
| `accept_negotiation` | dev u operador | Acepta la última oferta de la otra parte; el acuerdo toma esas condiciones y pasa a `Active`. |
| `close_negotiation` | dev u operador | Cierra una negociación y le devuelve el alquiler al operador. |
| `pay` | cliente | Paga un acuerdo `Active` en USDC; lo divide (comisión, dev, operador), cierra los períodos vencidos y aplica la compra forzosa una vez habilitada. |
| `buyout` | operador | Paga el precio de compra (o lo que falte) de una vez, el camino normal; el acuerdo pasa a `Bought`. |
| `revert` | cualquiera | Devuelve la licencia al dev si pasó el plazo sin ventas y la compra no se habilitó; el acuerdo pasa a `Reverted`. |

Invariantes que garantiza el program y cubren los tests: `comisión + dev + operador == monto` en cada cobro (el resto de redondeo va al dev), toda la aritmética es entera con overflow chequeado, las cuentas de token de destino se validan contra el acuerdo (dueño y mint) en cada instrucción, `Bought` y `Reverted` son finales, y las condiciones no cambian después de aceptar.

### Front
**Export estático** de Next.js (`output: "export"`) con `@solana/kit`, Wallet Standard y un cliente TypeScript generado con **Codama** desde el IDL de Anchor. Todo habla con Solana desde el navegador: no hay backend con lógica de negocio. Páginas: Explorar (buscador y filtros), Publicar, Mis publicaciones, Mis negociaciones, Mis acuerdos, panel del acuerdo, checkout y Cómo funciona, en inglés y español. Conectar la wallet es el login.

### Subida de portadas (Cloudflare Pages Functions + R2)
Las portadas son el único dato off-chain. `POST /api/upload` (en `web/functions/`) exige un mensaje firmado por la wallet (Ed25519, válido 5 minutos), acepta solo archivos JPG/PNG/WebP reales (chequeados por sus primeros bytes) de hasta 1 MB, los guarda en un bucket R2 **privado** con nombres UUID aleatorios y aplica límites en KV: 5 subidas por hora por wallet, 20 por día por IP, 10.000 por mes y 1 GB en total. `GET /api/image/<id>` es la única forma de leer una imagen, con caché inmutable. El acuerdo guarda solo la URL de la imagen. Los acuerdos sin portada muestran una generada con su nombre y categoría.

## Seguridad
El program y la función de subida se revisaron contra el checklist de seguridad de Solana (validación de cuentas, firmantes, PDAs, cuentas mutables duplicadas, overflow, cierre de cuentas, CPIs de tokens, transiciones de estado, turnos y versionado de negociaciones; vencimiento de firmas, replay, límites de uso, tipo de archivo y topes de almacenamiento). Se encontró un problema bloqueante y se corrigió con un test de regresión: una negociación vieja podía aceptarse sobre un acuerdo recreado con el mismo `deal_id`. El detalle, el modelo de amenazas y los límites conocidos están en **[SECURITY.md](SECURITY.md)** (en inglés).

## Tests
**65 tests** en Rust con **LiteSVM** (`anchor/programs/novate/tests/`), con viaje en el tiempo sobre el reloj del cluster para probar períodos, rachas, inactividad y compras. Cada criterio de aceptación del intent tiene su propio test, y cada arreglo de seguridad del program tiene un test de regresión.

```bash
cd anchor
NO_DNA=1 anchor build
NO_DNA=1 anchor test       # corre cargo test -p novate contra target/deploy/novate.so
cargo clippy -p novate
```

## Deploys
Todo lo que se ve en el sitio son **datos de demo en devnet**: los proyectos publicados son ficticios (salvo Tex AI) y los acuerdos de "En curso y cerrados" los creó el equipo con USDC de prueba para mostrar cada estado (activo, comprado, revertido).

- **Program (devnet):** `3myHP2rjN2DF4LjSmuW84nJCTCgLHXeYGJkWg3HtNKbv` · [Solana Explorer](https://explorer.solana.com/address/3myHP2rjN2DF4LjSmuW84nJCTCgLHXeYGJkWg3HtNKbv?cluster=devnet)
- **Front:** https://novate.pages.dev (Cloudflare Pages)
- **Mint del USDC de prueba (devnet):** `AEbEenCVABRoRwChVg4Sj2CFcApyCug4zti69Z8Gzz3`

## Probarlo
**En el navegador:** abrí https://novate.pages.dev con una wallet como Phantom en **devnet**, recorré Explorar, publicá un acuerdo o abrí una negociación desde una segunda wallet. Mirá [Cómo funciona](https://novate.pages.dev/como-funciona) en el sitio.

**En local.** Requisitos: Rust estable, Solana CLI 4.1.x, Anchor CLI 1.2.1, Node 22+ (en Windows, la toolchain de Solana corre en WSL).

```bash
# Program: build y tests
cd anchor
NO_DNA=1 anchor build
NO_DNA=1 anchor test

# Front
cd web
npm install
npm run codama:js   # genera el cliente TS desde anchor/target/idl/novate.json
npm run dev         # http://localhost:3000 (variables en web/.env.example)

# Demo de punta a punta (crear, aceptar, 3 períodos de cobros, comprar, revertir y negociar)
cd scripts
npm install
CLUSTER=localnet PERIOD_SECS=10 INACTIVITY_SECS=10 npx tsx setup.ts   # USDC de prueba y wallets
CLUSTER=localnet PERIOD_SECS=10 INACTIVITY_SECS=10 npx tsx demo.ts
```

Para la demo local, levantá Surfpool (`surfpool start --offline --no-deploy`) y desplegá `anchor/target/deploy/novate.so` con `solana program deploy`. Los scripts leen las keypairs de `~/.config/solana/` (`id.json` paga) y de `~/.config/solana/novate/` (`dev`, `operator`, `payer`); se configuran con `KEYS_DIR`. Con `CLUSTER=devnet` corren contra devnet.

**Deploy del front (Cloudflare Pages):**
```bash
cd web
# web/.env.local con NEXT_PUBLIC_USDC_MINT (el mint de scripts/.demo-state.json) y NEXT_PUBLIC_NOVATE_MOCK=0
npm run build                                                        # genera web/out
npx wrangler pages deploy out --project-name novate --branch main   # incluye web/functions
```

## Botón de pago
Un dev puede vender desde su propio sitio sin escribir código. En **Mis publicaciones** (o en el panel del acuerdo), cada acuerdo `Active` tiene **"Copiar botón de pago"**, que genera un link HTML simple con estilos en línea (sin JavaScript ni iframe) y una vista previa:

```html
<a href="https://novate.pages.dev/checkout?id=<deal>&amount=9.99&return=https%3A%2F%2Fexample.com%2Fthanks" style="...">Pay with Novate</a>
```

- `amount` (opcional): número positivo de hasta 6 decimales; si es válido, el checkout lo muestra precargado y sin editar. Los valores inválidos se ignoran y el cliente escribe el monto.
- `return` (opcional): solo se aceptan URLs `https://` (o `http://localhost` para probar); cualquier otra se ignora. Tras un pago confirmado, el checkout muestra **"Volver a <dominio>"**, que lleva a la URL de retorno con `?novate_tx=<firma>`. **Nunca redirige solo**: el cliente hace clic.
- Los acuerdos que no están `Active` muestran el botón deshabilitado, con el motivo.

**Verificar `novate_tx` en tu servidor:** [`examples/verify-payment.mjs`](examples/verify-payment.mjs) (Node 18+, sin dependencias) comprueba que la transacción está finalizada, es un `pay` de Novate sobre *tu* acuerdo y que el cliente mandó al menos el USDC esperado. Guardá las firmas usadas para que un pago no habilite acceso dos veces. Probalo con el pago del video:

```bash
node examples/verify-payment.mjs 22M7QonxnMxZgKs6d2yyg7DLnT6FpuaqfQCkQqTEpUcNUtAfk4W8bcapvzUEGn74MmPmSYyazxBQRwCiEW42Bx15 HzyCFSRB8Zy5QBjpPJmAru23ZkLcivqySLWEVjmRAamq 10
# { ok: true, paid: 10, payer: '21QV...Pbw9', slot: 527067363 }
```

Ese pago también está [en Solana Explorer](https://explorer.solana.com/tx/22M7QonxnMxZgKs6d2yyg7DLnT6FpuaqfQCkQqTEpUcNUtAfk4W8bcapvzUEGn74MmPmSYyazxBQRwCiEW42Bx15?cluster=devnet): una transacción, +0,30 a Novate, +4,365 al dev y +5,335 al operador.

## Qué es on-chain y qué no
- **On-chain:** la plata (cada cobro y su división), la licencia de operación, las publicaciones, las negociaciones y las reglas de compra y reversión.
- **Off-chain:** las portadas (en R2; el acuerdo guarda solo el link) y la entrega del repo, del dominio y de las cuentas. Hoy eso es un acuerdo entre las partes; integrarlo con registradores y GitHub está en el roadmap.

## Límites conocidos
Lo que el program no puede garantizar, dicho de frente, y qué haríamos después:
- **Cobros por fuera de Novate.** El program reparte todo lo que pasa por él, pero no ve si el dev cobra por otro lado (su propia wallet, un procesador de tarjetas). Hoy la defensa es económica y visible: el operador maneja el canal de venta y manda a los clientes al checkout del acuerdo, cada cobro es público on-chain y el producto puede dar acceso solo con un `novate_tx` verificado. Próximo paso: una garantía opcional del dev que el operador pueda reclamar, y vínculos verificados entre el acuerdo y el dominio y el repo del producto.
- **Regla de inactividad.** Si no entran ventas por Novate antes de habilitarse la compra, la licencia vuelve al dev. Tiene dos huecos: un dev podría desviar cobros y esperar el plazo (el operador lo ve on-chain mucho antes de que venza), y hoy **cualquier pago, aunque sea mínimo, reinicia el plazo**, así que un operador sin ventas reales podría quedarse con la licencia pagándose unos micro-USDC ([SECURITY.md](SECURITY.md), S10). Próximo paso: que solo cuenten como actividad los pagos que superen un mínimo o la meta del período.
- **Compra forzosa y caja del operador.** Lo normal es un solo pago de `buyout`. Si el operador no paga, el 100% de su parte va al dev hasta cubrir el precio. Un plazo de gracia o una amortización parcial son una decisión de producto para la v2.
- **El primer cobro crea cuentas de token.** Si el dev, el operador o la tesorería todavía no tienen cuenta de USDC, el checkout la crea y el cliente paga ese alquiler una vez (unos 0,002 SOL por cuenta). En producción, las partes las crearían al aceptar el acuerdo.
- **Configuración de devnet.** El program es actualizable con una sola autoridad y la tesorería es una constante. Las dos cosas sirven para una demo en devnet y cambian antes de mainnet (autoridad multisig, tesorería configurable y auditoría externa). La lista completa está en [SECURITY.md](SECURITY.md).

## Roadmap
- Pagos con tarjeta convertidos a USDC antes de llegar al program, para que funcione con cualquier producto.
- Licencia como NFT transferible.
- Marketplace de proyectos y operadores con historial verificable.
- Auditoría externa antes de cualquier deploy en mainnet.

## Qué se hizo antes y durante la hackathon
Cronología honesta (el historial completo está en los commits):
- **Antes del kick-off (vie 27/11, de 02:00 a 05:15, hora de Argentina):** los documentos de planificación, el andamiaje del proyecto (plantilla de Anchor + Next.js) y una primera versión del program (`create_deal`, `accept_deal`, `pay` con la división, períodos, racha, compra y `revert`) con sus tests en LiteSVM, los scripts de demo y un primer front.
- **Durante la hackathon (desde el 27/11 a las 12:00):** las reglas del equipo (wallets distintas, compra forzosa, sin reversión con la compra habilitada), publicaciones editables con versión, negociación privada, subida de portadas a R2, el deploy en devnet, el front completo (rediseño, Explorar con filtros y acuerdos en curso, botón de pago, checkout, inglés y español), la revisión de seguridad y sus arreglos (S1, S2 y otros), la verificación de pagos y el video de la demo.

## Equipo
- Santino Hickethier: backend y program.
- Agustín Bravo: diseño y front.
- Santiago Longarini: producto.

## Licencia
[MIT](LICENSE)
