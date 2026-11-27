// Crea el USDC de prueba (6 decimales), fondea con SOL a dev, operador y cliente,
// crea las cuentas de token de las 4 partes y les acuña USDC al cliente y al operador.
// Idempotente: si ya hay un mint guardado para este cluster, lo reutiliza.
import { generateKeyPairSigner, lamports } from "@solana/kit";
import { getCreateAccountInstruction, getTransferSolInstruction } from "@solana-program/system";
import {
  getCreateAssociatedTokenIdempotentInstructionAsync,
  getInitializeMint2Instruction,
  getMintSize,
  getMintToInstruction,
  TOKEN_PROGRAM_ADDRESS,
} from "@solana-program/token";
import { ata, CLUSTER, fmtUsdc, loadSigner, readState, rpc, send, tokenBalance, TREASURY, USDC, writeState } from "./lib.ts";

const SOL_PER_WALLET = 50_000_000n; // 0,05 SOL: fees y renta de la cuenta del acuerdo
const USDC_PAYER = 200n * USDC;
const USDC_OPERATOR = 200n * USDC;

async function main() {
  console.log(`Novate setup en ${CLUSTER}`);
  const funder = await loadSigner("funder");
  const dev = await loadSigner("dev");
  const operator = await loadSigner("operator");
  const payer = await loadSigner("payer");
  const { value: bal } = await rpc.getBalance(funder.address).send();
  console.log(`  funder ${funder.address}: ${Number(bal) / 1e9} SOL`);

  // 1. SOL para las tres wallets que firman.
  const transfers = [];
  for (const w of [dev, operator, payer]) {
    const { value } = await rpc.getBalance(w.address).send();
    if (value < SOL_PER_WALLET / 2n) {
      transfers.push(getTransferSolInstruction({ source: funder, destination: w.address, amount: lamports(SOL_PER_WALLET) }));
    }
  }
  if (transfers.length) await send(funder, transfers, "SOL a dev, operador y cliente");

  // 2. USDC de prueba.
  let mintAddress = readState()?.mint;
  if (!mintAddress) {
    const mint = await generateKeyPairSigner();
    const space = BigInt(getMintSize());
    const rent = await rpc.getMinimumBalanceForRentExemption(space).send();
    await send(
      funder,
      [
        getCreateAccountInstruction({ payer: funder, newAccount: mint, lamports: rent, space, programAddress: TOKEN_PROGRAM_ADDRESS }),
        getInitializeMint2Instruction({ mint: mint.address, decimals: 6, mintAuthority: funder.address }),
      ],
      `mint USDC de prueba ${mint.address}`,
    );
    mintAddress = mint.address;
    writeState({ cluster: CLUSTER, mint: mintAddress });
  } else {
    console.log(`  mint ya creado: ${mintAddress}`);
  }
  const mint = mintAddress as Parameters<typeof ata>[1];

  // 3. Cuentas de token (ATA) de las 4 partes.
  const owners = { dev: dev.address, operator: operator.address, payer: payer.address, treasury: TREASURY };
  const createAtas = await Promise.all(
    Object.values(owners).map((owner) => getCreateAssociatedTokenIdempotentInstructionAsync({ payer: funder, owner, mint })),
  );
  await send(funder, createAtas, "cuentas de token de dev, operador, cliente y plataforma");

  // 4. USDC al cliente (para pagar) y al operador (para comprar).
  const payerAta = await ata(payer.address, mint);
  const operatorAta = await ata(operator.address, mint);
  await send(
    funder,
    [
      getMintToInstruction({ mint, token: payerAta, mintAuthority: funder, amount: USDC_PAYER }),
      getMintToInstruction({ mint, token: operatorAta, mintAuthority: funder, amount: USDC_OPERATOR }),
    ],
    "USDC al cliente y al operador",
  );
  console.log(`  cliente: ${fmtUsdc(await tokenBalance(payerAta))}, operador: ${fmtUsdc(await tokenBalance(operatorAta))}`);
  console.log(`Listo. Mint: ${mint}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
