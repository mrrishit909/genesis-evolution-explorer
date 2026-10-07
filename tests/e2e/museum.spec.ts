// Museum mode: autoplay from a scene script, pause on touch, resume when idle, skip a broken step, keep running offline.
import { expect, test } from "@playwright/test";
import { ready, state } from "./helpers.ts";

const kiosk = async (page: import("@playwright/test").Page) => (await state(page)).kiosk as { on: boolean; state: { step: number; playing: boolean; errors: number; log: string[] } };

test("autoplay advances, pauses on input, resumes after the idle period, recovers from a failed step", async ({ page }) => {
  await ready(page, "/?kiosk=1&idle=1500");
  await expect(page.getByRole("region", { name: "Museum tour" })).toContainText("molten, barren Earth");
  await expect.poll(async () => (await kiosk(page)).state.step, { timeout: 12_000 }).toBe(1);
  await page.mouse.click(700, 300);
  await expect.poll(async () => (await kiosk(page)).state.playing).toBe(false);
  await expect(page.getByRole("region", { name: "Museum tour" })).toContainText("paused");
  await expect.poll(async () => (await kiosk(page)).state.playing, { timeout: 5000 }).toBe(true);
  // break the next step: the kiosk logs it and moves on instead of freezing
  await page.getByRole("button", { name: "Exit museum mode" }).waitFor();
  const s = await kiosk(page);
  await page.evaluate(() => (window as unknown as { __genesisBreak?: () => void }).__genesisBreak?.());
  await expect.poll(async () => (await kiosk(page)).state.errors, { timeout: 15_000 }).toBeGreaterThan(0);
  expect((await kiosk(page)).state.log.some((l) => l.startsWith("skipped"))).toBe(true);
  expect((await kiosk(page)).state.step).not.toBe(s.state.step);
});

test("keeps running offline from the service-worker cache", async ({ page, context }) => {
  await ready(page, "/?kiosk=1");
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload(); // now controlled by the worker, which caches what it serves
  await expect.poll(async () => ((await state(page)).load as { status: string }).status, { timeout: 30_000 }).toBe("ready");
  await page.waitForTimeout(1500);
  await context.setOffline(true);
  await page.reload();
  await expect.poll(async () => ((await state(page)).load as { status: string }).status, { timeout: 30_000 }).toBe("ready");
  await expect(page.getByRole("region", { name: "Museum tour" })).toBeVisible();
  await context.setOffline(false);
});
