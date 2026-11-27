// Publica los proyectos de ejemplo de scripts/seed/projects.json (estado Abierto) para que
// Explorar y la portada tengan contenido en la demo. Correr DESPUÉS del último redeploy del
// program (si el layout de Deal cambia, las cuentas viejas dejan de leerse).
//   PowerShell: $env:CLUSTER='devnet'; $env:KEYS_DIR='\\wsl$\Ubuntu\home\santino\.config\solana'; npx tsx seed.ts
import { readFileSync } from "node:fs";
import type { Address } from "@solana/kit";
import novate from "../web/app/generated/novate/index.ts";
const { findDealPda, getCreateDealInstructionAsync, priceFormula } = novate;
import { CLUSTER, loadSigner, readState, send } from "./lib.ts";

type Tier = { min: number; max: number; price: number };
type Project = {
  slug: string; real: boolean; name: string; url: string; category: number; description: string; image_url: string;
  split_dev_bps: number; threshold: number; required_streak: number; period_secs: number; inactivity_secs: number;
  price: { Fixed?: { price: number }; Tiered?: { tiers: Tier[] }; Multiple?: { multiplier: number } };
};

function toFormula(p: Project["price"]) {
  if (p.Fixed) return priceFormula("Fixed", { price: BigInt(p.Fixed.price) });
  if (p.Multiple) return priceFormula("Multiple", { multiplier: BigInt(p.Multiple.multiplier) });
  if (p.Tiered) return priceFormula("Tiered", { tiers: p.Tiered.tiers.map((t) => ({ min: BigInt(t.min), max: BigInt(t.max), price: BigInt(t.price) })) });
  throw new Error("fórmula de precio vacía");
}

async function main() {
  const state = readState();
  if (!state) throw new Error(`No hay mint para ${CLUSTER}: corré primero \`npm run setup\`.`);
  const mint = state.mint as Address;
  const dev = await loadSigner("dev");
  const projects: Project[] = JSON.parse(readFileSync(new URL("./seed/projects.json", import.meta.url), "utf8"));
  const only = process.argv[2]; // opcional: publicar uno solo por slug
  const base = BigInt(Date.now());
  for (const [i, p] of projects.entries()) {
    if (only && p.slug !== only) continue;
    const dealId = base + BigInt(i);
    const [deal] = await findDealPda({ dev: dev.address, dealId });
    const ix = await getCreateDealInstructionAsync({
      dev, mint, dealId,
      name: p.name, url: p.url, description: p.description, category: p.category, imageUrl: p.image_url,
      splitDevBps: p.split_dev_bps, threshold: BigInt(p.threshold), requiredStreak: p.required_streak,
      periodSecs: BigInt(p.period_secs), inactivitySecs: BigInt(p.inactivity_secs), price: toFormula(p.price),
    });
    await send(dev, [ix], `publica "${p.name}" (${deal})`);
  }
  console.log("Listo: proyectos de ejemplo publicados en estado Abierto.");
}

main().catch((e) => { console.error(e); process.exit(1); });
