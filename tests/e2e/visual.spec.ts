// Visual regression of the extinction sequence at fixed points (?xf= freezes it), plus the 4.5 Ga start.
import { expect, test } from "@playwright/test";
import { ready } from "./helpers.ts";

test("K-Pg sequence: before, mid-collapse, aftermath; barren Earth", async ({ page }) => {
  for (const [xf, name] of [[0, "kpg-impact"], [0.5, "kpg-collapse"], [1, "kpg-aftermath"]] as const) {
    await ready(page, `/?x=k-pg&xf=${xf}`);
    await page.waitForTimeout(2500); // viewport and globe tweens settle (the sequence itself is frozen)
    await expect(page.locator(".tree")).toHaveScreenshot(`${name}.png`);
  }
  await ready(page, "/");
  await page.waitForTimeout(1500);
  await expect(page).toHaveScreenshot("barren-earth.png", { mask: [page.locator(".intro")] });
});

test("Pause motion freezes the extinction sequence mid-collapse", async ({ page }) => {
  await ready(page, "/?enter=1&t=100");
  await page.getByRole("button", { name: /Cretaceous–Paleogene \(K-Pg\)/ }).click();
  await expect(page.getByText("Lineages collapsing…")).toBeVisible({ timeout: 5000 });
  await page.getByRole("button", { name: "Pause motion" }).click();
  await page.waitForTimeout(5000); // longer than the whole collapse
  await expect(page.getByText("Lineages collapsing…")).toBeVisible();
  await page.getByRole("button", { name: "Resume motion" }).click();
  await expect(page.getByText("Aftermath")).toBeVisible({ timeout: 6000 });
});
