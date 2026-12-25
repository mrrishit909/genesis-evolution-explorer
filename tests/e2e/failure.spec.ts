// The data service going down, and the GPU context being lost, are both demonstrated and recover.
import { expect, test } from "@playwright/test";
import { ready, state } from "./helpers.ts";
// Chrome on the Linux CI runner sometimes crashes the tab ("This page couldn't load") right after a WebGL context is
// lost on purpose; the app's own handler only flips a flag. On CI these tests get two retries and must still pass.
test.describe.configure({ retries: process.env.CI ? 2 : 0 });

test("data service outage: backoff, last data stays usable, recovery", async ({ page }) => {
  await ready(page, "/?enter=1&t=0");
  await page.getByRole("button", { name: /Failure lab/ }).click();
  await page.getByRole("menuitem", { name: "Take the data service down" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Data service unavailable" })).toBeVisible({ timeout: 10_000 });
  await expect.poll(async () => ((await state(page)).feed as { status: string }).status).toBe("retrying");
  await page.locator('.branch[data-id="mammalia"]').click(); // still usable
  await expect.poll(async () => (await state(page)).selected).toBe("mammalia");
  await page.getByRole("button", { name: /Failure lab/ }).click();
  await page.getByRole("menuitem", { name: "Bring the data service back" }).click();
  await expect(page.getByText(/Data service recovered/).first()).toBeVisible({ timeout: 30_000 });
});

test("GPU context loss falls back to the text timeline and comes back", async ({ page }) => {
  await ready(page, "/?enter=1");
  await page.locator(".globe canvas").waitFor();
  // wait until the scene has rendered and its context-loss listener is attached (it samples renderer stats twice a second)
  await expect.poll(() => page.evaluate(() => !!(window as unknown as { __genesis: { telemetry: () => { render: unknown } } }).__genesis.telemetry().render)).toBe(true);
  await page.evaluate(() => { const c = document.querySelector<HTMLCanvasElement>(".globe canvas")!; (window as unknown as { __lose: unknown }).__lose = c.getContext("webgl2")!.getExtension("WEBGL_lose_context"); (window as unknown as { __lose: { loseContext(): void } }).__lose.loseContext(); });
  await expect.poll(async () => (await state(page)).webgl).toBe("lost");
  await expect(page.getByRole("main", { name: "Text timeline" })).toContainText("GPU context was lost");
  await page.evaluate(() => (window as unknown as { __lose: { restoreContext(): void } }).__lose.restoreContext());
  await expect.poll(async () => (await state(page)).webgl).toBe("ok");
});
