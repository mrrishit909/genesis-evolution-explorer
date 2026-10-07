import { expect, type Page } from "@playwright/test";

export const state = (page: Page) => page.evaluate(() => {
  const h = (window as unknown as { __genesis?: { state: () => Record<string, unknown>; clock: { t: number } } }).__genesis;
  if (!h) return { view: null, load: { status: "booting" } } as Record<string, unknown>;
  const s = h.state();
  return { view: s.view, selected: s.selected, time: s.time, clock: h.clock.t, load: s.load, feed: s.feed, extinction: s.extinction, kiosk: s.kiosk, reduced: s.reduced, listView: s.listView, webgl: s.webgl, renderer: s.renderer, stress: !!s.stress };
});
export async function ready(page: Page, url = "/") {
  await page.goto(url);
  await expect.poll(async () => ((await state(page)).load as { status: string }).status, { timeout: 30_000 }).toBe("ready");
}
export const branches = (page: Page) => page.locator(".tree-svg g.branch");
