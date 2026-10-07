// Reduced motion and the text timeline keep every fact; the tree works from the keyboard.
import { expect, test } from "@playwright/test";
import { ready, state } from "./helpers.ts";

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("extinctions go straight to the aftermath; the text timeline has every fact", async ({ page }) => {
    await ready(page, "/?enter=1&t=100");
    expect((await state(page)).reduced).toBe(true);
    await page.getByRole("button", { name: /End-Permian/ }).click();
    await expect(page.getByText("Aftermath")).toBeVisible();
    await expect(page.getByRole("complementary", { name: "Inspector" })).toContainText("trilobites");
    await page.keyboard.press("l");
    const list = page.getByRole("main", { name: "Text timeline" });
    await expect(list.getByRole("table")).toBeVisible();
    await expect(list).toContainText("End-Permian mass extinction, about 96% of species");
    await expect(list).toContainText("Burgess, Bowring & Shen 2014");
    await expect(list.locator(".textree li")).toHaveCount(56);
  });
});

test("keyboard: tab to a branch, open it, move through the tree, go to the parent", async ({ page }) => {
  await ready(page, "/?enter=1&t=0");
  const b = page.locator('.branch[data-id="mammalia"]');
  await b.focus();
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await state(page)).selected).toBe("mammalia");
  await page.keyboard.press("Backspace");
  await expect.poll(async () => (await state(page)).selected).toBe("synapsida");
  await page.keyboard.press("ArrowDown");
  await expect.poll(async () => (await state(page)).selected).not.toBe("synapsida");
  await page.keyboard.press("e");
  await expect.poll(async () => (await state(page)).view).toBe("extinction");
  const unnamed = await page.locator("button:visible").evaluateAll((bs) => bs.filter((x) => !(x.textContent ?? "").trim() && !x.getAttribute("aria-label")).length);
  expect(unnamed).toBe(0);
  expect(await page.locator(".branch").first().getAttribute("aria-label")).toMatch(/First appears .* Ma/);
  await page.keyboard.press("?");
  await expect(page.getByRole("dialog", { name: "Keyboard" })).toBeVisible();
});
