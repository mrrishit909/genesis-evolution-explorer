// A 20,000-leaf synthetic phylogeny drawn with WebGL; zooming in hands over to Canvas and then to SVG. Budgets are reported.
import { expect, test } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { ready, state } from "./helpers.ts";

test("hybrid renderer by zoom on a 20,000-leaf tree, and first-interactive time", async ({ page }) => {
  const t0 = Date.now();
  await ready(page, "/?enter=1&t=0");
  const firstInteractiveMs = Date.now() - t0;
  expect((await state(page)).renderer).toBe("svg");
  await page.getByRole("button", { name: /Failure lab/ }).click();
  await page.getByRole("menuitem", { name: /Stress test/ }).click();
  await expect.poll(async () => (await state(page)).renderer, { timeout: 15_000 }).toBe("webgl");
  const tree = page.locator(".tree");
  const box = (await tree.boundingBox())!;
  const seen: string[] = ["webgl"];
  for (let i = 0; i < 60 && seen.at(-1) !== "svg"; i++) {
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5);
    await page.mouse.wheel(0, -500);
    await page.waitForTimeout(120);
    const r = (await state(page)).renderer as string;
    if (r !== seen.at(-1)) seen.push(r);
  }
  expect(seen).toEqual(["webgl", "canvas", "svg"]);
  const t = await page.evaluate(() => (window as unknown as { __genesis: { telemetry: () => Record<string, unknown> } }).__genesis.telemetry());
  mkdirSync("docs", { recursive: true });
  writeFileSync("docs/performance-e2e.json", JSON.stringify({ note: "headless Chrome, SwiftShader (software GL): frame rate is a floor", firstInteractiveMs, rendererSequenceOnZoom: seen, ...t }, null, 1));
  expect(firstInteractiveMs).toBeLessThan(5000);
});
