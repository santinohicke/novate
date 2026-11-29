import type { Deal } from "./types";

/**
 * Acuerdos que no se muestran en Explorar: los que crearon los tests de punta a punta en devnet
 * y las copias repetidas de la demo. Siguen on-chain y se pueden abrir por su link.
 */
const HIDDEN_DEAL_IDS = new Set([
  "9Rb3LQVzcHd19fzfpF9R3q1CJmdiLoC92EcEBiJxSRyt",
  "2o6vfd1nW7Rp7donrqQSY7kFMmND6GG2nZiB29qJpVd4",
  "EjViF7mpe13iSAXLyZv6PyHzjScZkbu64Hh5d2J2PAqL",
]);

export function isListedDeal(deal: Deal): boolean {
  return !HIDDEN_DEAL_IDS.has(deal.id) && !/^E2E\b/i.test(deal.productName);
}
