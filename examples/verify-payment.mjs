// Verify a Novate payment on your server before granting access (Node 18+, no dependencies).
const NOVATE_PROGRAM = "3myHP2rjN2DF4LjSmuW84nJCTCgLHXeYGJkWg3HtNKbv";
const USDC_MINT = "AEbEenCVABRoRwChVg4Sj2CFcApyCug4zti69Z8Gzz3"; // devnet test USDC

export async function verifyNovatePayment(signature, { deal, minUsdc, rpc = "https://api.devnet.solana.com" }) {
  const res = await fetch(rpc, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0", id: 1, method: "getTransaction",
      params: [signature, { encoding: "jsonParsed", commitment: "finalized", maxSupportedTransactionVersion: 0 }],
    }),
  });
  const tx = (await res.json()).result;
  if (!tx || tx.meta.err) return { ok: false, reason: "not found, not finalized or failed" };

  // 1. It is a Novate `pay` on *your* deal.
  const msg = tx.transaction.message;
  const onDeal = msg.instructions.some((ix) => ix.programId === NOVATE_PROGRAM && ix.accounts?.includes(deal));
  const isPay = tx.meta.logMessages?.includes("Program log: Instruction: Pay");
  if (!onDeal || !isPay) return { ok: false, reason: "not a Novate payment for this deal" };

  // 2. The customer (fee payer) sent at least the expected amount of USDC.
  const payer = msg.accountKeys[0].pubkey;
  const balance = (list) =>
    list.filter((b) => b.owner === payer && b.mint === USDC_MINT).reduce((s, b) => s + Number(b.uiTokenAmount.uiAmountString), 0);
  const paid = balance(tx.meta.preTokenBalances) - balance(tx.meta.postTokenBalances);
  if (paid + 1e-9 < minUsdc) return { ok: false, reason: `paid ${paid} USDC, expected ${minUsdc}` };

  // 3. Store `signature` as used, so the same payment can't unlock access twice.
  return { ok: true, paid, payer, slot: tx.slot };
}

// Usage: node examples/verify-payment.mjs <signature> <deal> <minUsdc>
// Example (the 10 USDC payment from the demo video):
//   node examples/verify-payment.mjs 22M7QonxnMxZgKs6d2yyg7DLnT6FpuaqfQCkQqTEpUcNUtAfk4W8bcapvzUEGn74MmPmSYyazxBQRwCiEW42Bx15 HzyCFSRB8Zy5QBjpPJmAru23ZkLcivqySLWEVjmRAamq 10
if (process.argv[1]?.endsWith("verify-payment.mjs")) {
  const [signature, deal, minUsdc] = process.argv.slice(2);
  if (!signature || !deal || !minUsdc) {
    console.error("usage: node examples/verify-payment.mjs <signature> <deal> <minUsdc>");
    process.exit(1);
  }
  console.log(await verifyNovatePayment(signature, { deal, minUsdc: Number(minUsdc) }));
}
