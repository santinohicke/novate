# Prueba de punta a punta desde la interfaz

Wallet de prueba (Wallet Standard) que firma con las claves de demo de devnet. Las claves se leen en Node y **nunca entran a la página**: la página solo pide firmas por funciones expuestas.

```powershell
cd scripts/e2e
npm i playwright@1 serve@14
npx playwright install chromium
npx serve ../../web/out -l 4321      # en otra terminal: el front estático contra devnet
node flow.mjs publish                # después: edit3, offer submit 40, counter, accept, pay
```

- Claves: `\wsl$\Ubuntu\home\santino\.config\solana\novate\{dev,operator,payer}.json` (fuera del repo).
- El estado de la corrida (id del acuerdo) queda en `flow.json` (ignorado por git).
- La subida de imágenes solo funciona contra https://novate.pages.dev (`BASE=https://novate.pages.dev node flow.mjs upload`).
- Resultado de la primera corrida: `docs/sdd/changes/negociacion/e2e.md`.
