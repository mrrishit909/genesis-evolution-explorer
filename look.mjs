import { chromium } from "@playwright/test";
const out = "/tmp/claude-501/gen";
const b = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 1400, height: 860 } });
const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
const ready = async (q = "") => { await p.goto("http://127.0.0.1:8479/" + q); await p.waitForFunction(() => window.__genesis?.state().load.status === "ready", null, { timeout: 30000 }); };
await ready();
await p.waitForTimeout(1200); await p.screenshot({ path: `${out}/0-intro.png` });
for (const n of [1, 2, 3]) { await p.getByLabel("Introduction").evaluate((el, k) => el.querySelectorAll("[data-chapter]")[k].scrollIntoView(), n); await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/${n}-intro.png` }); }
await p.getByRole("button", { name: "Follow theropods to birds" }).click(); await p.waitForTimeout(2000); await p.screenshot({ path: `${out}/4-theropoda.png` });
await ready("?x=k-pg"); await p.waitForTimeout(2600); await p.screenshot({ path: `${out}/5-kpg-mid.png` }); await p.waitForTimeout(3500); await p.screenshot({ path: `${out}/6-kpg-after.png` });
await ready("?sel=passer_domesticus&t=0"); await p.waitForTimeout(2000); await p.screenshot({ path: `${out}/7-sparrow.png` });
console.log(JSON.stringify(errs.slice(0, 8)));
await b.close();
