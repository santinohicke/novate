// Genera el cliente TS (Kit) del program a partir del IDL de Anchor.
// Reemplaza `codama run js`, que falla al cargar codama.json en Windows.
import { readFileSync } from "node:fs";
import { createFromRoot } from "codama";
import { rootNodeFromAnchor } from "@codama/nodes-from-anchor";
import { renderVisitor } from "@codama/renderers-js";

const idlPath = new URL("../../anchor/target/idl/novate.json", import.meta.url);
const outDir = new URL("../app/generated/novate", import.meta.url);

const idl = JSON.parse(readFileSync(idlPath, "utf8"));
const codama = createFromRoot(rootNodeFromAnchor(idl));
await codama.accept(
  renderVisitor(
    decodeURIComponent(outDir.pathname).replace(/^\/([A-Za-z]:)/, "$1")
  )
);
console.log("Cliente Codama generado en app/generated/novate");
