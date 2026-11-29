# Novate

[English](README.md) · **Español**

**Acuerdos de revenue-share con opción de compra que se ejecutan solos, para micro-SaaS que cobran en USDC sobre Solana.**

> Proyecto de la Dev3pack Global Hackathon 2026 · Equipo EdUCA (Buenos Aires, Argentina)

https://github.com/user-attachments/assets/6b2c7f52-5c12-4555-9875-2e1c8304aac7

[![Ver la demo de Novate (2:16)](assets/demo-thumbnail.png)](https://youtu.be/D5NabyqE2Bg)

- **Video de la demo (2:16):** https://youtu.be/D5NabyqE2Bg
- **App:** https://novate.pages.dev (Solana **devnet**, USDC de prueba: sin plata real)
- **Program ID (devnet):** `3myHP2rjN2DF4LjSmuW84nJCTCgLHXeYGJkWg3HtNKbv` · [ver en Solana Explorer](https://explorer.solana.com/address/3myHP2rjN2DF4LjSmuW84nJCTCgLHXeYGJkWg3HtNKbv?cluster=devnet)

## El problema
Miles de side projects de desarrolladores están terminados, tienen dominio y algunos usuarios, y facturan entre $0 y $300 por mes. Mueren porque el dev no tiene tiempo para hacer marketing y ventas.
Del otro lado hay gente de growth y ventas que podría hacerlos crecer, pero no sabe programar ni mantener software, y comprar un proyecto a ciegas es una apuesta: quiere comprobar que rinde antes de pagarlo. Novate les permite probar antes de comprar.

## La solución
Novate convierte el producto en un **acuerdo on-chain** entre el dev y un operador:

1. El dev **publica** su producto (link, categoría, descripción y portada) con sus condiciones: porcentaje de reparto, meta mensual, plazo sin ventas y el precio de compra (fijo, por niveles de ingreso o un múltiplo del ingreso mensual). Mientras nadie lo tomó, puede **editar** la publicación o despublicarla.
2. Un operador **firma lo publicado** (indicando la versión que vio) o abre una **negociación privada** con el dev: oferta contra oferta, solo condiciones, hasta que una parte acepta la última oferta de la otra. Al aceptar, recibe la **licencia de operación** on-chain y las reglas quedan fijas.
3. Cada cobro del producto entra en USDC por el checkout de Novate, y el program **lo divide en el momento**: la parte del dev, la del operador y una comisión chica de la plataforma.
4. Si el operador supera la meta durante 3 períodos seguidos, **se habilita la compra** al precio pactado y el operador **compra el negocio con un solo pago** (`buyout`). Si no paga, el program cobra igual: **la parte del operador de cada cobro va al dev hasta cubrir el precio** (compra forzosa). En los dos casos, al completarse el negocio es del operador y Novate sale del medio.
5. Si pasa el plazo sin ninguna venta **antes** de habilitarse la compra, **la licencia vuelve sola al dev**.
6. El dev y el operador siempre son wallets distintas.

Nadie tiene que confiar en nadie: las reglas son código público y verificable.

## Cómo funciona (técnico)
- **Program** en Rust con Anchor: `create_deal`, `update_terms`, `close_deal`, `accept_deal` (con la versión vista), `open_negotiation`, `counter_offer`, `accept_negotiation`, `close_negotiation`, `pay`, `buyout` y `revert`.
- **Negociación:** cuenta PDA `["negotiation", deal, operator]` con la última oferta y quién la hizo; solo la otra parte puede aceptar o contraofertar. Una negociación no cambia la publicación.
- **Program** sin bóveda: cada cobro se transfiere directo (`transfer_checked`) a la plataforma, al dev y al operador. Aritmética entera con overflow chequeado; el resto de redondeo va al dev.
- **Períodos** que se cierran solos en el siguiente cobro, compra o reversión (sin crons).
- **Precio de compra** pactado al crear: fijo, por niveles (hasta 5 tramos `[min, max)`) o múltiplo del ingreso mensual (promedio de la racha que habilitó la compra). Se fija al habilitarse la compra.
- **Compra forzosa:** con la compra habilitada no hay reversión; si el operador no paga el precio de una, su parte de cada cobro lo va cubriendo hasta completarlo.
- **Front** en Next.js con `@solana/kit`, Wallet Standard y un cliente TypeScript generado con Codama desde el IDL. Secciones: Explorar (con buscador y filtros), Mis publicaciones, Mis negociaciones y Mis acuerdos; inglés y español.
- **Portadas:** se suben a Cloudflare R2 (bucket privado) por una función de Pages (`/api/upload`) que exige la firma de la wallet, limita 5 subidas por hora por wallet y 20 por día por IP, acepta solo JPG/PNG/WebP de hasta 1 MB y tiene topes globales de almacenamiento.
- **Tests**: 65 tests en Rust con LiteSVM (cada criterio de aceptación del intent tiene el suyo, con viaje en el tiempo sobre el reloj del cluster).
- **Seguridad:** revisión documentada en [SECURITY.md](SECURITY.md) (en inglés).
- Red: **devnet** con USDC de prueba. Program ID: `3myHP2rjN2DF4LjSmuW84nJCTCgLHXeYGJkWg3HtNKbv`.

## Probarlo
Requisitos: Rust estable, Solana CLI 4.1.x, Anchor CLI 1.2.1, Node 22+ (en Windows, la toolchain de Solana corre en WSL).

```bash
# Program: build y tests (65 tests con LiteSVM)
cd anchor
anchor build
anchor test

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

### Deploy del front (Cloudflare Pages)
El front es un sitio 100% estático (`output: "export"`): todo habla con Solana desde el navegador.

```bash
cd web
# web/.env.local con NEXT_PUBLIC_USDC_MINT (el mint de scripts/.demo-state.json) y NEXT_PUBLIC_NOVATE_MOCK=0
npm run build                                   # genera web/out
npx wrangler pages deploy out --project-name novate --branch main   # https://novate.pages.dev (incluye web/functions)
```

Para la demo local, levantá Surfpool (`surfpool start --offline --no-deploy`) y desplegá `anchor/target/deploy/novate.so` con `solana program deploy`. Los scripts leen las keypairs de `~/.config/solana/` (`id.json` paga) y de `~/.config/solana/novate/` (`dev`, `operator`, `payer`); se configuran con `KEYS_DIR`. Con `CLUSTER=devnet` corren contra devnet.

**Demo en vivo:** https://novate.pages.dev (devnet; necesitás una wallet como Phantom en devnet).

## Qué es on-chain y qué no
- On-chain: la plata (cada cobro y su división), la licencia de operación, las publicaciones, las negociaciones y las reglas de compra y reversión.
- Off-chain: las imágenes de portada (en R2; en el acuerdo queda solo el link) y la entrega del repo, del dominio y de las cuentas. Hoy queda como acuerdo entre las partes; en el roadmap está integrarlo con registradores y GitHub.

## Verificar un pago en tu servidor
[`examples/verify-payment.mjs`](examples/verify-payment.mjs) (Node 18+, sin dependencias) comprueba que la transacción de `novate_tx` está finalizada, es un `pay` de Novate sobre *tu* acuerdo y que el cliente mandó al menos el monto esperado. Guardá las firmas usadas para que un pago no habilite acceso dos veces. El pago del video está [en Solana Explorer](https://explorer.solana.com/tx/22M7QonxnMxZgKs6d2yyg7DLnT6FpuaqfQCkQqTEpUcNUtAfk4W8bcapvzUEGn74MmPmSYyazxBQRwCiEW42Bx15?cluster=devnet): una transacción, +0,30 a Novate, +4,365 al dev y +5,335 al operador.

## Límites conocidos
- **Cobros por fuera de Novate:** el program reparte todo lo que pasa por él, pero no ve si el dev cobra por otro lado. Hoy la defensa es económica y visible: el operador maneja el canal de venta y manda a los clientes al checkout del acuerdo, cada cobro es público on-chain y el producto puede dar acceso solo con un `novate_tx` verificado. Próximo paso: una garantía opcional del dev que el operador pueda reclamar, y vínculos verificados entre el acuerdo y el dominio y el repo del producto.
- **Regla de inactividad:** si no entran ventas por Novate antes de habilitarse la compra, la licencia vuelve al dev. Un dev podría desviar cobros y esperar el plazo; el operador lo ve on-chain mucho antes. En el roadmap: un plazo mínimo y una verificación de que el operador sigue activo.
- **Compra forzosa y caja del operador:** lo normal es pagar la compra de una vez. Si no paga, el 100% de su parte va al dev hasta cubrir el precio. Un plazo de gracia o una amortización parcial quedan para una v2.
- **El primer cobro crea cuentas de token:** si el dev, el operador o la tesorería no tienen cuenta de USDC, el checkout la crea y el cliente paga ese alquiler una vez (unos 0,002 SOL por cuenta).
- **Configuración de devnet:** el program es actualizable con una sola autoridad y la tesorería es una constante. Ambas cosas cambian antes de mainnet (multisig, tesorería configurable y auditoría externa). Detalle en [SECURITY.md](SECURITY.md).

## Roadmap
- Pagos con tarjeta convertidos a USDC antes de llegar al contrato, para que funcione con cualquier producto.
- Licencia como NFT transferible.
- Marketplace de proyectos y operadores con historial verificable.

## Equipo
- Santino Hickethier: backend y program.
- Agustín Bravo: diseño y front.
- Santiago Longarini: producto.

## Licencia
MIT
