import { chromium } from "playwright";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { walletPage } from "./harness.mjs";
const K = String.raw`\\wsl$\Ubuntu\home\santino\.config\solana\novate`;
const BASE = process.env.BASE ?? "http://localhost:4321";
const STEP = process.argv[2];
const st = existsSync("flow.json") ? JSON.parse(readFileSync("flow.json", "utf8")) : {};
const save = () => writeFileSync("flow.json", JSON.stringify(st, null, 2));

export const dump = async (p, label, n = 2500) => {
  console.log(`\n===== ${label} (${p.url()}) =====\n` + (await p.locator("main").innerText()).slice(0, n));
  const f = await p.$$eval("main input, main select, main textarea, main button", (els) => els.filter((e) => e.offsetParent !== null).map((e) => `${e.tagName}|${e.type || ""}|${e.id || ""}|${e.placeholder || ""}|${(e.innerText || e.value || "").replace(/\s+/g, " ").slice(0, 50)}`));
  console.log("-- campos --\n" + f.join("\n"));
};
const toasts = async (p) => (await p.locator("[data-sonner-toast]").allInnerTexts()).map((t) => t.replace(/\s+/g, " "));

async function as(browser, who) {
  const name = `E2E ${who}`;
  const w = await walletPage(browser, `${K}\\${who}.json`, name);
  await w.page.goto(BASE + "/explorar");
  await w.page.waitForTimeout(2000);
  await w.page.getByRole("button", { name: /connect wallet|conectar/i }).first().click();
  await w.page.getByText(name).first().click();
  await w.page.waitForTimeout(1200);
  console.log(`${who}: ${w.address}`);
  return w.page;
}

const browser = await chromium.launch();
try {
  if (STEP === "publish") {
    const p = await as(browser, "dev");
    await p.goto(BASE + "/publicar"); await p.waitForTimeout(2000);
    st.ts = Date.now().toString().slice(-5);
    await p.fill("#productName", `E2E Bot ${st.ts}`);
    await p.fill("#productUrl", "https://example.com/e2e");
    await p.selectOption("#category", { index: 3 });
    await p.fill("#description", "Prueba automatica de punta a punta desde la interfaz (devnet).");
    const texts = p.locator("main input[type=text]:not(#productName):not(#mint)");
    await texts.nth(1).fill("1");   // meta por periodo
    await p.getByRole("button", { name: /60 s/ }).click();
    await p.getByRole("button", { name: /90 s/ }).click();
    await texts.nth(2).fill("5");   // precio fijo
    await p.getByRole("button", { name: /publish project|publicar proyecto/i }).click();
    await p.waitForTimeout(12000);
    console.log("toasts:", await toasts(p));
    st.deal = new URL(p.url()).searchParams.get("id");
    console.log("deal:", st.deal); save();
    await dump(p, "tras publicar", 1500);
  }
  if (STEP === "edit") {
    const p = await as(browser, "dev");
    await p.goto(BASE + "/mis-publicaciones"); await p.waitForTimeout(3000);
    await dump(p, "mis publicaciones");
  }
  if (STEP === "edit2") {
    const p = await as(browser, "dev");
    await p.goto(BASE + "/mis-publicaciones"); await p.waitForTimeout(3000);
    await p.getByRole("button", { name: /edit listing|editar/i }).first().click();
    await p.waitForTimeout(1500);
    await dump(p, "form de editar", 3500);
  }
  if (STEP === "edit3") {
    const p = await as(browser, "dev");
    await p.goto(BASE + "/mis-publicaciones"); await p.waitForTimeout(3000);
    await p.getByRole("button", { name: /edit listing|editar/i }).first().click();
    await p.waitForTimeout(1500);
    const form = p.locator("main textarea").first();
    await form.fill("Version 2 editada desde la interfaz por la prueba E2E.");
    // precio fijo: ultimo input de texto visible del formulario de edicion
    const texts = p.locator("main input[type=text]");
    const n = await texts.count();
    await texts.nth(n - 1).fill("4");
    await p.getByRole("button", { name: /save new version|guardar/i }).click();
    await p.waitForTimeout(12000);
    console.log("toasts:", await toasts(p));
    await p.goto(BASE + "/acuerdo?id=" + st.deal); await p.waitForTimeout(3500);
    console.log((await p.locator("main").innerText()).slice(0, 700));
  }
  if (STEP === "offer") {
    const p = await as(browser, "operator");
    await p.goto(BASE + "/acuerdo?id=" + st.deal); await p.waitForTimeout(3500);
    await p.getByRole("button", { name: /open private negotiation|negociaci/i }).click();
    await p.waitForTimeout(1500);
    const range = p.locator("main input[type=range]").first();
    console.log("range antes:", await range.inputValue(), "min/max/step:", await range.getAttribute("min"), await range.getAttribute("max"), await range.getAttribute("step"));
    if (process.argv[3] === "submit") {
      await range.evaluate((el, v) => {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
        setter.call(el, v); el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true }));
      }, process.argv[4]);
      await p.waitForTimeout(500);
      console.log("range despues:", await range.inputValue());
      const btns = await p.locator("main button").allInnerTexts();
      console.log("botones:", btns.map((b) => b.replace(/\s+/g, " ")));
      await p.getByRole("button", { name: /send offer|enviar|submit offer|open negotiation|abrir/i }).last().click();
      await p.waitForTimeout(12000);
      console.log("toasts:", await toasts(p));
    }
    await dump(p, "operador tras abrir negociacion", 3000);
  }
  if (STEP === "counter") {
    const p = await as(browser, "dev");
    await p.goto(BASE + "/mis-negociaciones"); await p.waitForTimeout(3500);
    await p.getByRole("button", { name: /counter-offer|contraofert/i }).first().click();
    await p.waitForTimeout(1500);
    const range = p.locator("main input[type=range]").first();
    console.log("range inicial (deberia ser la oferta, 40):", await range.inputValue());
    await range.evaluate((el, v) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      setter.call(el, v); el.dispatchEvent(new Event("input", { bubbles: true }));
    }, "45");
    const btns = (await p.locator("main button").allInnerTexts()).map((b) => b.replace(/[\s]+/g, " "));
    console.log("botones:", btns.join(" | "));
    await p.getByRole("button", { name: /send counter|enviar contra|send offer|send/i }).last().click();
    await p.waitForTimeout(12000);
    console.log("toasts:", await toasts(p));
    await p.goto(BASE + "/mis-negociaciones"); await p.waitForTimeout(3500);
    console.log((await p.locator("main").innerText()).slice(0, 1200));
  }
  if (STEP === "accept") {
    const p = await as(browser, "operator");
    await p.goto(BASE + "/mis-negociaciones"); await p.waitForTimeout(3500);
    console.log((await p.locator("main").innerText()).slice(0, 1200));
    await p.getByRole("button", { name: /accept/i }).first().click();
    await p.waitForTimeout(12000);
    console.log("toasts:", await toasts(p));
    await p.goto(BASE + "/acuerdo?id=" + st.deal); await p.waitForTimeout(3500);
    console.log((await p.locator("main").innerText()).slice(0, 1500));
  }
  if (STEP === "pay") {
    const p = await as(browser, "payer");
    await p.goto(BASE + "/checkout?id=" + st.deal); await p.waitForTimeout(3500);
    await p.fill("#payAmount", "10");
    await p.waitForTimeout(500);
    await p.getByRole("button", { name: /^pay /i }).click();
    await p.waitForTimeout(12000);
    console.log("toasts:", await toasts(p));
    console.log((await p.locator("main").innerText()).slice(0, 1200));
    await p.goto(BASE + "/acuerdo?id=" + st.deal); await p.waitForTimeout(3500);
    console.log("----- acuerdo -----");
    console.log((await p.locator("main").innerText()).slice(0, 900));
  }
  if (STEP === "upload") {
    const p = await as(browser, "dev");
    await p.goto(BASE + "/publicar"); await p.waitForTimeout(2500);
    await p.setInputFiles("input[type=file]", "cover.png");
    await p.waitForTimeout(10000);
    const v = await p.locator("main input[placeholder^='/api/image']").inputValue();
    console.log("link de imagen tras subir:", v || "(vacío)");
    console.log("aviso:", (await p.locator("main").innerText()).split(String.fromCharCode(10)).filter((l) => /upload|subida/i.test(l)));
    if (v) { const r = await p.request.get(new URL(v, BASE).href); console.log("GET imagen:", r.status(), r.headers()["content-type"], r.headers()["cache-control"]); }
    const third = await as(browser, "payer");
    await third.goto(BASE + "/explorar"); await third.waitForTimeout(3000);
    const t = await third.locator("main").innerText();
    console.log("explorar menciona negociaciones u ofertas:", /negotiat|offer|negociac|oferta/i.test(t));
  }
  if (STEP === "look") {
    const who = process.argv[3]; const path = process.argv[4];
    const p = await as(browser, who);
    await p.goto(BASE + path); await p.waitForTimeout(3500);
    await dump(p, `${who} ${path}`, 4000);
  }
} catch (e) { console.log("ERROR:", e.message.split("\n")[0]); }
await browser.close();
