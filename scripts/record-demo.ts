// Records the section 17 scenario as a captioned video (docs/video/demo.webm, then ffmpeg -> demo.mp4). Drives the static export
// served by scripts/serve.ts on :8479. Captions are an overlay injected for the recording only.
import { chromium, type Page } from "@playwright/test";
import { mkdirSync, renameSync } from "node:fs";

const url = process.env.URL ?? "http://127.0.0.1:8479/";
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
mkdirSync("docs/video", { recursive: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: "docs/video", size: { width: 1280, height: 720 } } });
const page = await ctx.newPage();
const wait = (ms: number) => page.waitForTimeout(ms);
async function caption(p: Page, text: string, ms = 3500) {
  await p.evaluate((t) => {
    let el = document.getElementById("rec-caption");
    if (!el) { el = document.createElement("div"); el.id = "rec-caption"; el.style.cssText = "position:fixed;left:50%;top:64px;transform:translateX(-50%);z-index:99;max-width:820px;padding:10px 16px;border-radius:10px;background:rgba(5,7,12,.9);border:1px solid #5ec8a8;color:#e8ecf1;font:15px/1.4 system-ui;text-align:center;pointer-events:none"; document.body.appendChild(el); }
    el.textContent = t;
  }, text);
  await wait(ms);
}
const inspector = () => page.getByRole("complementary", { name: "Inspector" });

await page.goto(url);
await page.waitForFunction(() => (window as unknown as { __genesis?: { state: () => { load: { status: string } } } }).__genesis?.state().load.status === "ready", null, { timeout: 60_000 });
await caption(page, "GENESIS: the tree of life through time. Clades, dates and extinctions are cited; fossils and continents are synthetic stand-ins.", 5000);
const intro = page.getByLabel("Introduction");
const scroll = async (n: number) => { for (let i = 0; i < n; i++) { await intro.evaluate((el) => el.scrollBy(0, 60)); await wait(110); } };
await caption(page, "4.5 billion years ago the surface is molten. Scrolling moves time forward: the crust cools and oceans form.", 300);
await scroll(30); await wait(2500);
await caption(page, "Continents appear as simplified blocks; the tree starts to grow as lineages reach their first-appearance ranges.", 300);
await scroll(30); await wait(3000);
await caption(page, "56 cited lineages and the Big Five mass extinctions.", 300);
await scroll(28); await wait(2500);
await page.getByRole("button", { name: "Explore the tree" }).click();
await page.getByRole("button", { name: "4.5 Ga", exact: true }).click();
await caption(page, "Playing time from 4.5 billion years ago: each branch appears when the evidence allows; the faded start is the dating range.", 300);
await page.getByRole("combobox", { name: /Speed/ }).selectOption("0.05");
await page.getByRole("button", { name: "Play", exact: true }).click();
await wait(14000);
await page.getByRole("button", { name: "Pause", exact: true }).click();
await page.getByRole("button", { name: "Jump to the dinosaurs" }).click();
await caption(page, "150 million years ago, the Jurassic. Archaeopteryx is on the tree; crown birds are not, yet.", 5000);
await page.locator('.branch[data-id="theropoda"]').click();
await caption(page, "Theropods: the camera frames their lineage; everything outside it recedes. The globe shows their (synthetic) occurrences.", 6000);
for (const n of ["coelurosaurs", "paravians", "birds and their closest relatives"]) { await inspector().locator("ul.mini").first().getByRole("button", { name: n }).click(); await wait(1800); }
await caption(page, "Following the line from theropods to Avialae, the group that includes birds.", 4000);
await page.keyboard.press("Escape");
await page.getByRole("button", { name: /Cretaceous–Paleogene \(K-Pg\)/ }).click();
await caption(page, "66 million years ago: the Chicxulub impact. Eleven lineages in this tree end here and their branches collapse; the rows close up.", 7000);
await caption(page, "About 76% of species lost (Barnosky et al. 2011). Crown birds and mammals cross the boundary.", 5000);
await page.getByRole("button", { name: "Replay" }).waitFor();
await page.keyboard.press("Escape");
await page.getByRole("button", { name: /End-Permian/ }).click();
await caption(page, "The end-Permian, 251.9 million years ago: the largest of the five, about 96% of species. Trilobites end here after almost 270 million years.", 9000);
await page.keyboard.press("Escape");
await page.keyboard.press("Control+k");
await page.getByPlaceholder(/Search taxa/).pressSequentially("house sparrow", { delay: 80 });
await wait(500);
await page.keyboard.press("Enter");
await caption(page, "A house sparrow today. Its ancestry runs back 24 steps, through theropods and the first animals, to the first cells.", 7000);
await inspector().getByRole("list", { name: "Lineage, oldest first" }).getByRole("button", { name: "dinosaurs", exact: true }).click();
await caption(page, "Every entry carries its sources and keeps its date as a range, not a single number.", 5000);
await page.keyboard.press("Backspace");
await caption(page, "From the keyboard: Backspace goes to the parent lineage, arrow keys move through the tree, E steps through the extinctions.", 5000);
await page.keyboard.press("l");
await caption(page, "The text timeline: every fact without motion or WebGL, oldest first, with citations.", 5000);
await page.getByRole("main", { name: "Text timeline" }).evaluate((el) => el.scrollTo({ top: 900, behavior: "smooth" }));
await wait(3000);
await page.keyboard.press("l");
await page.getByRole("button", { name: /Failure lab/ }).click();
await page.getByRole("menuitem", { name: "Take the data service down" }).click();
await caption(page, "Failure: the data service goes down. Everything already loaded keeps working while the client retries with backoff.", 7000);
await page.getByRole("button", { name: /Failure lab/ }).click();
await page.getByRole("menuitem", { name: "Bring the data service back" }).click();
await page.getByText(/Data service recovered/).first().waitFor({ timeout: 40_000 });
await caption(page, "The service is back: tree and occurrences reload, nothing lost.", 4000);
await page.getByRole("button", { name: "Museum mode" }).click();
await caption(page, "Museum mode plays a structured scene script; touching it pauses, it resumes when idle, and it runs offline from the cache.", 16000);
await page.getByRole("button", { name: "Exit museum mode" }).click();
await caption(page, "Code, tests and the write-up: github.com/mrrishit909/genesis-evolution-explorer.", 4000);
const v = page.video();
await ctx.close();
await browser.close();
if (v) renameSync(await v.path(), "docs/video/demo.webm");
console.log("wrote docs/video/demo.webm");
