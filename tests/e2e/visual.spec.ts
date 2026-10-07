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
