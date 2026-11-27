# Novate

**Acuerdos de revenue-share con opción de compra que se ejecutan solos, para micro-SaaS que cobran en USDC sobre Solana.**

> Proyecto de la Dev3pack Global Hackathon 2026 · Equipo EdUCA (Buenos Aires, Argentina)

## El problema
Miles de side projects de desarrolladores están terminados, tienen dominio y algunos usuarios, y facturan entre $0 y $300 por mes. Mueren porque el dev no tiene tiempo para hacer marketing y ventas.
Del otro lado hay gente de growth y ventas que podría hacerlos crecer, pero no tiene USD 10.000 para comprarlos ni confianza para operar un negocio ajeno sin contrato.

## La solución
Novate convierte el producto en un **acuerdo on-chain** entre el dev y un operador:

1. El dev publica su producto y, junto con el operador, fija las reglas: porcentaje de reparto, meta mensual, plazo sin ventas y el precio de compra (fijo, por niveles de ingreso o un múltiplo del ingreso mensual).
2. El operador acepta y recibe la **licencia de operación** on-chain.
3. Cada cobro del producto entra en USDC por el checkout de Novate, y el program **lo divide en el momento**: la parte del dev, la del operador y una comisión chica de la plataforma.
4. Si el operador supera la meta durante 3 períodos seguidos, **se habilita la compra** al precio pactado. Después de la compra, el negocio es del operador y Novate sale del medio.
5. Si pasa el plazo sin ninguna venta, **la licencia vuelve sola al dev**.

Nadie tiene que confiar en nadie: las reglas son código público y verificable.

## Cómo funciona (técnico)
- **Program** en Rust con Anchor: `create_deal`, `accept_deal`, `pay`, `buyout` y `revert`.
- **Program** sin bóveda: cada cobro se transfiere directo (`transfer_checked`) a la plataforma, al dev y al operador. Aritmética entera con overflow chequeado; el resto de redondeo va al dev.
- **Períodos** que se cierran solos en el siguiente cobro, compra o reversión (sin crons).
- **Precio de compra** pactado al crear: fijo, por niveles (hasta 5 tramos `[min, max)`) o múltiplo del ingreso mensual (promedio de la racha que habilitó la compra).
- **Front** en Next.js con `@solana/kit`, Wallet Standard y un cliente TypeScript generado con Codama desde el IDL.
- **Tests**: 31 tests en Rust con LiteSVM (cada criterio de aceptación del intent tiene el suyo, con viaje en el tiempo sobre el reloj del cluster).
- Red: **devnet** con USDC de prueba. Program ID: `3myHP2rjN2DF4LjSmuW84nJCTCgLHXeYGJkWg3HtNKbv`.

## Probarlo
Requisitos: Rust estable, Solana CLI 4.1.x, Anchor CLI 1.2.1, Node 22+ (en Windows, la toolchain de Solana corre en WSL).

```bash
# Program: build y tests (31 tests con LiteSVM)
cd anchor
anchor build
anchor test

# Front
cd web
npm install
npm run codama:js   # genera el cliente TS desde anchor/target/idl/novate.json
npm run dev         # http://localhost:3000 (variables en web/.env.example)

# Demo de punta a punta (crear, aceptar, 3 períodos de cobros, comprar y revertir)
cd scripts
npm install
CLUSTER=localnet PERIOD_SECS=10 INACTIVITY_SECS=10 npx tsx setup.ts   # USDC de prueba y wallets
CLUSTER=localnet PERIOD_SECS=10 INACTIVITY_SECS=10 npx tsx demo.ts
```

Para la demo local, levantá Surfpool (`surfpool start --offline --no-deploy`) y desplegá `anchor/target/deploy/novate.so` con `solana program deploy`. Los scripts leen las keypairs de `~/.config/solana/` (`id.json` paga) y de `~/.config/solana/novate/` (`dev`, `operator`, `payer`); se configuran con `KEYS_DIR`. Con `CLUSTER=devnet` corren contra devnet.

## Qué es on-chain y qué no
- On-chain: la plata (cada cobro y su división), la licencia de operación y las reglas de compra y reversión.
- Off-chain: la entrega del repo, del dominio y de las cuentas. Hoy queda como acuerdo entre las partes; en el roadmap está integrarlo con registradores y GitHub.

## Roadmap
- Pagos con tarjeta convertidos a USDC antes de llegar al contrato, para que funcione con cualquier producto.
- Licencia como NFT transferible.
- Marketplace de proyectos y operadores con historial verificable.

## Equipo
- Santino Hickethier: backend y program.
- Agustín Bravo: diseño y front.

## Licencia
MIT
