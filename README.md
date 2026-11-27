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
- **Front** en Next.js con wallet adapter.
- Desplegado en **devnet** con USDC de prueba. Program ID: `PENDIENTE`.

## Probarlo
`PENDIENTE (T1/T4)`: instalación, tests y demo local.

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
