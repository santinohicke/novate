// Next 16 con `output: "export"` escribe los segmentos RSC como `<ruta>/__next.<seg>/__PAGE__.txt`,
// pero al navegar con <Link> el cliente los pide como `<ruta>/__next.<seg>.__PAGE__.txt` y recibe 404
// (la navegación igual funciona, recargando la página entera). Este paso copia cada archivo al
// nombre plano que pide el cliente, para que la navegación sea instantánea en Cloudflare Pages.
import { copyFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const OUT = new URL("../out/", import.meta.url).pathname.replace(
  /^\/([A-Za-z]:)/,
  "$1"
);
let copied = 0;

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (!statSync(full).isDirectory()) continue;
    if (name.startsWith("__next.")) {
      for (const file of readdirSync(full)) {
        const src = join(full, file);
        const dest = join(dir, `${name}.${file}`);
        if (statSync(src).isFile() && !existsSync(dest)) {
          copyFileSync(src, dest);
          copied++;
        }
      }
    }
    walk(full);
  }
}

if (!existsSync(OUT)) {
  console.error("fix-rsc-paths: no existe out/ (¿corriste next build?)");
  process.exit(1);
}
walk(OUT);
console.log(
  `fix-rsc-paths: ${copied} archivos RSC copiados al nombre que pide el cliente`
);
