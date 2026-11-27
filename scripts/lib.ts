// Utilidades comunes de los scripts de demo (Kit 8 + cliente Codama de Novate).
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import {
  address,
  appendTransactionMessageInstructions,
  assertIsTransactionWithBlockhashLifetime,
  createKeyPairSignerFromBytes,
  createSolanaRpc,
  createSolanaRpcSubscriptions,
  createTransactionMessage,
  getSignatureFromTransaction,
  pipe,
  sendAndConfirmTransactionFactory,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  type Address,
  type Instruction,
  type KeyPairSigner,
} from "@solana/kit";
import { findAssociatedTokenPda, TOKEN_PROGRAM_ADDRESS } from "@solana-program/token";

export const CLUSTER = process.env.CLUSTER ?? "devnet";
const RPC_URLS: Record<string, [string, string]> = {
  devnet: ["https://api.devnet.solana.com", "wss://api.devnet.solana.com"],
  localnet: ["http://127.0.0.1:8899", "ws://127.0.0.1:8900"],
};
const [rpcUrl, wsUrl] = RPC_URLS[CLUSTER] ?? [CLUSTER, CLUSTER.replace(/^http/, "ws")];
export const rpc = createSolanaRpc(rpcUrl);
export const rpcSubscriptions = createSolanaRpcSubscriptions(wsUrl);
const sendAndConfirm = sendAndConfirmTransactionFactory({ rpc, rpcSubscriptions });

/** Program desplegado (ver README). */
export const PROGRAM_ID = address("3myHP2rjN2DF4LjSmuW84nJCTCgLHXeYGJkWg3HtNKbv");
/** Wallet de la plataforma fijada en el program (constants.rs). */
export const TREASURY = address("Hb1CnZXcmijNohCdwP5QcJQaPxf5RN6Dzpcek5sYRm8S");
export const USDC = 1_000_000n; // 6 decimales

// Keypairs fuera del repo. En esta máquina viven en WSL; desde Windows:
// KEYS_DIR=\\wsl$\Ubuntu\home\<usuario>\.config\solana
const KEYS_DIR = process.env.KEYS_DIR ?? join(homedir(), ".config", "solana");

export async function loadSigner(name: string): Promise<KeyPairSigner> {
  const file = name === "funder" ? join(KEYS_DIR, "id.json") : join(KEYS_DIR, "novate", `${name}.json`);
  const bytes = new Uint8Array(JSON.parse(readFileSync(file, "utf8")));
  return createKeyPairSignerFromBytes(bytes);
}

export async function send(feePayer: KeyPairSigner, instructions: Instruction[], label: string) {
  const { value: blockhash } = await rpc.getLatestBlockhash().send();
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(feePayer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
    (m) => appendTransactionMessageInstructions(instructions, m),
  );
  const tx = await signTransactionMessageWithSigners(message);
  assertIsTransactionWithBlockhashLifetime(tx);
  await sendAndConfirm(tx, { commitment: "confirmed" });
  const sig = getSignatureFromTransaction(tx);
  console.log(`  ✓ ${label}: ${explorerTx(sig)}`);
  return sig;
}

export function explorerTx(sig: string) {
  if (CLUSTER === "devnet") return `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
  return sig;
}

export async function ata(owner: Address, mint: Address): Promise<Address> {
  const [pda] = await findAssociatedTokenPda({ owner, mint, tokenProgram: TOKEN_PROGRAM_ADDRESS });
  return pda;
}

export async function tokenBalance(account: Address): Promise<bigint> {
  const { value } = await rpc.getTokenAccountBalance(account).send();
  return BigInt(value.amount);
}

export function fmtUsdc(units: bigint) {
  return `${units / USDC}.${(units % USDC).toString().padStart(6, "0").replace(/0+$/, "") || "0"} USDC`;
}

/** Hora del cluster (unix, s): es la que usa el program para los períodos. */
export async function clusterTime(): Promise<number> {
  const slot = await rpc.getSlot({ commitment: "confirmed" }).send();
  const t = await rpc.getBlockTime(slot).send();
  return Number(t);
}

export async function waitUntilClusterTime(target: number, label: string) {
  for (;;) {
    const now = await clusterTime();
    if (now >= target) return;
    const left = target - now;
    console.log(`  … esperando ${left}s (${label})`);
    await new Promise((r) => setTimeout(r, Math.min(left, 10) * 1000));
  }
}

const STATE_FILE = new URL("./.demo-state.json", import.meta.url);
export type DemoState = { cluster: string; mint: string };
export function readState(): DemoState | null {
  if (!existsSync(STATE_FILE)) return null;
  const s = JSON.parse(readFileSync(STATE_FILE, "utf8")) as DemoState;
  return s.cluster === CLUSTER ? s : null;
}
export function writeState(s: DemoState) {
  writeFileSync(STATE_FILE, JSON.stringify(s, null, 2) + "\n");
}
