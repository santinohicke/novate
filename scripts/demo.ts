// Ciclo completo de Novate contra el cluster (devnet por defecto):
//  A) crear -> aceptar -> 3 períodos con cobros que cumplen la meta -> comprar.
//  B) crear -> aceptar -> pasa el plazo sin ventas -> cualquiera revierte.
// Requiere `npm run setup` antes (USDC de prueba y wallets fondeadas).
import type { Address } from "@solana/kit";
// El cliente generado vive en web/ (paquete CommonJS para tsx): se importa entero.
import novate from "../web/app/generated/novate/index.ts";
const {
  DealStatus,
  fetchDeal,
  findDealPda,
  getAcceptDealInstruction,
  getBuyoutInstruction,
  getCreateDealInstructionAsync,
  getPayInstruction,
  getRevertInstruction,
  priceFormula,
} = novate;
import { ata, clusterTime, CLUSTER, fmtUsdc, loadSigner, readState, rpc, send, tokenBalance, TREASURY, USDC, waitUntilClusterTime } from "./lib.ts";

const PERIOD_SECS = BigInt(process.env.PERIOD_SECS ?? "60"); // la demo del intent usa 60 s
const INACTIVITY_SECS = BigInt(process.env.INACTIVITY_SECS ?? "30");
const THRESHOLD = 10n * USDC;
const PAYMENT = 10n * USDC;
const PRICE = 50n * USDC;

async function main() {
  const state = readState();
  if (!state) throw new Error(`No hay mint para ${CLUSTER}: corré primero \`npm run setup\`.`);
  const mint = state.mint as Address;
  const dev = await loadSigner("dev");
  const operator = await loadSigner("operator");
  const payer = await loadSigner("payer");
  const tokens = {
    dev: await ata(dev.address, mint),
    operator: await ata(operator.address, mint),
    payer: await ata(payer.address, mint),
    treasury: await ata(TREASURY, mint),
  };
  const balances = async () =>
    Object.fromEntries(await Promise.all(Object.entries(tokens).map(async ([k, v]) => [k, await tokenBalance(v)]))) as Record<keyof typeof tokens, bigint>;

  const createDeal = async (dealId: bigint, name: string, inactivitySecs: bigint) => {
    const [deal] = await findDealPda({ dev: dev.address, dealId });
    const ix = await getCreateDealInstructionAsync({
      dev,
      mint,
      dealId,
      name,
      url: "https://example.com",
      splitDevBps: 5000,
      threshold: THRESHOLD,
      requiredStreak: 3,
      periodSecs: PERIOD_SECS,
      inactivitySecs,
      price: priceFormula("Fixed", { price: PRICE }),
    });
    await send(dev, [ix], `dev crea "${name}" (${deal})`);
    await send(operator, [getAcceptDealInstruction({ operator, deal })], "operador acepta");
    return deal;
  };
  const pay = (deal: Address, amount: bigint) =>
    send(
      payer,
      [
        getPayInstruction({
          payer,
          deal,
          mint,
          payerToken: tokens.payer,
          treasuryToken: tokens.treasury,
          devToken: tokens.dev,
          operatorToken: tokens.operator,
          amount,
        }),
      ],
      `cliente paga ${fmtUsdc(amount)}`,
    );

  const base = BigInt(Math.floor(Date.now() / 1000)); // ids únicos por corrida
  console.log(`Novate demo en ${CLUSTER} (período ${PERIOD_SECS}s, plazo sin ventas ${INACTIVITY_SECS}s)`);

  // ---------- A: cobros, racha y compra ----------
  console.log("\nA) Cobros, racha y compra");
  const dealA = await createDeal(base, "Bot de alertas", PERIOD_SECS * 10n);
  const acceptedAt = Number((await fetchDeal(rpc, dealA)).data.acceptedAt);
  for (let i = 0; i < 3; i++) {
    if (i > 0) await waitUntilClusterTime(acceptedAt + i * Number(PERIOD_SECS) + 1, `período ${i}`);
    const before = await balances();
    await pay(dealA, PAYMENT);
    const after = await balances();
    console.log(
      `    plataforma +${fmtUsdc(after.treasury - before.treasury)}, dev +${fmtUsdc(after.dev - before.dev)}, operador +${fmtUsdc(after.operator - before.operator)}`,
    );
  }
  await waitUntilClusterTime(acceptedAt + 3 * Number(PERIOD_SECS) + 1, "cierre del 3.er período");
  const beforeBuy = await balances();
  await send(
    operator,
    [getBuyoutInstruction({ operator, deal: dealA, mint, operatorToken: tokens.operator, treasuryToken: tokens.treasury, devToken: tokens.dev })],
    `operador compra por ${fmtUsdc(PRICE)}`,
  );
  const afterBuy = await balances();
  const a = (await fetchDeal(rpc, dealA)).data;
  console.log(`    dev +${fmtUsdc(afterBuy.dev - beforeBuy.dev)}, plataforma +${fmtUsdc(afterBuy.treasury - beforeBuy.treasury)}`);
  console.log(`    estado: ${DealStatus[a.status]}, racha ${a.streak}, ingreso mensual ${fmtUsdc(a.monthlyRevenue)}`);
  if (a.status !== DealStatus.Bought) throw new Error("el acuerdo A no quedó Comprado");

  // ---------- B: reversión por falta de ventas ----------
  console.log("\nB) Reversión por falta de ventas");
  const dealB = await createDeal(base + 1n, "Extensión sin ventas", INACTIVITY_SECS);
  const acceptedB = Number((await fetchDeal(rpc, dealB)).data.acceptedAt);
  await waitUntilClusterTime(acceptedB + Number(INACTIVITY_SECS) + 1, "plazo sin ventas");
  await send(payer, [getRevertInstruction({ caller: payer, deal: dealB })], "un tercero revierte");
  const b = (await fetchDeal(rpc, dealB)).data;
  console.log(`    estado: ${DealStatus[b.status]}`);
  if (b.status !== DealStatus.Reverted) throw new Error("el acuerdo B no quedó Revertido");

  console.log(`\nDemo completa. Hora del cluster: ${await clusterTime()}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
