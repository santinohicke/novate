// Wallet de prueba (Wallet Standard) para Playwright. Las claves quedan en Node: la página
// solo pide firmas por funciones expuestas. Solo para devnet y claves de demo.
import { readFileSync } from "node:fs";
import { createPrivateKey, sign } from "node:crypto";

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
export function b58(bytes) {
  let n = 0n;
  for (const b of bytes) n = n * 256n + BigInt(b);
  let s = "";
  while (n > 0n) { s = B58[Number(n % 58n)] + s; n /= 58n; }
  for (const b of bytes) { if (b === 0) s = "1" + s; else break; }
  return s;
}
const b64u = (u8) => Buffer.from(u8).toString("base64url");

export function loadKey(path) {
  const arr = Uint8Array.from(JSON.parse(readFileSync(path, "utf8")));
  const seed = arr.slice(0, 32), pub = arr.slice(32, 64);
  const key = createPrivateKey({ key: { kty: "OKP", crv: "Ed25519", d: b64u(seed), x: b64u(pub) }, format: "jwk" });
  return { key, pub, address: b58(pub) };
}

function readShortVec(buf, off) {
  let len = 0, size = 0;
  for (;;) { const b = buf[off + size]; len |= (b & 0x7f) << (7 * size); size++; if ((b & 0x80) === 0) break; }
  return [len, size];
}

export function signTx(kp, txBytes) {
  const tx = Uint8Array.from(txBytes);
  const [nSig, s1] = readShortVec(tx, 0);
  const msgStart = s1 + nSig * 64;
  const msg = tx.slice(msgStart);
  let off = (msg[0] & 0x80) ? 1 : 0;
  const nReq = msg[off];
  off += 3;
  const [nKeys, s2] = readShortVec(msg, off);
  off += s2;
  let idx = -1;
  for (let i = 0; i < nKeys; i++) {
    const k = msg.slice(off + i * 32, off + (i + 1) * 32);
    if (Buffer.from(k).equals(Buffer.from(kp.pub))) { idx = i; break; }
  }
  if (idx < 0 || idx >= nReq) throw new Error(`la wallet ${kp.address} no es firmante de esta transacción`);
  const sig = sign(null, Buffer.from(msg), kp.key);
  tx.set(sig, s1 + idx * 64);
  return tx;
}

export async function walletPage(browser, keyPath, name) {
  const kp = loadKey(keyPath);
  const ctx = await browser.newContext({ locale: "es-AR" });
  const page = await ctx.newPage();
  await page.exposeFunction("__e2eSign", (b64) => Buffer.from(signTx(kp, Buffer.from(b64, "base64"))).toString("base64"));
  await page.exposeFunction("__e2eSignMsg", (b64) => Buffer.from(sign(null, Buffer.from(b64, "base64"), kp.key)).toString("base64"));
  await page.addInitScript(({ address, pub, name }) => {
    const dec = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    const enc = (u8) => btoa(String.fromCharCode(...u8));
    const chains = ["solana:devnet", "solana:localnet", "solana:mainnet", "solana:testnet"];
    const account = { address, publicKey: Uint8Array.from(pub), chains, features: ["solana:signTransaction", "solana:signMessage"] };
    const wallet = {
      version: "1.0.0", name, icon: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4=",
      chains, accounts: [account],
      features: {
        "standard:connect": { version: "1.0.0", connect: async () => ({ accounts: [account] }) },
        "standard:disconnect": { version: "1.0.0", disconnect: async () => {} },
        "standard:events": { version: "1.0.0", on: () => () => {} },
        "solana:signTransaction": {
          version: "1.0.0", supportedTransactionVersions: ["legacy", 0],
          signTransaction: async (...inputs) => Promise.all(inputs.map(async (i) => ({ signedTransaction: dec(await window.__e2eSign(enc(i.transaction))) }))),
        },
        "solana:signMessage": {
          version: "1.0.0",
          signMessage: async (...inputs) => Promise.all(inputs.map(async (i) => ({ signedMessage: i.message, signature: dec(await window.__e2eSignMsg(enc(i.message))) }))),
        },
      },
    };
    const cb = ({ register }) => register(wallet);
    window.dispatchEvent(new CustomEvent("wallet-standard:register-wallet", { detail: cb }));
    window.addEventListener("wallet-standard:app-ready", (e) => e.detail.register(wallet));
  }, { address: kp.address, pub: Array.from(kp.pub), name });
  page.on("pageerror", (e) => console.log(`[${name}] pageerror:`, e.message));
  return { page, ctx, address: kp.address };
}
