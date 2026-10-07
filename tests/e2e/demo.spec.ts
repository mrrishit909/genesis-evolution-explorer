// Blueprint 05, section 17, as a visitor would do it.
import { expect, test } from "@playwright/test";
import { branches, ready, state } from "./helpers.ts";

test("4.5 Ga -> tree grows -> dinosaurs -> theropods to birds -> K-Pg -> a modern bird's ancestry", async ({ page }) => {
  // 1. start at 4.5 billion years ago: barren Earth, no tree yet
  await ready(page);
  await expect(page.getByRole("heading", { name: /4.5 billion years ago/ })).toBeVisible();
  expect((await state(page)).clock).toBeGreaterThan(4000);
  await expect(branches(page)).toHaveCount(0);
  // the landing scroll moves time forward, from barren Earth to complex life
  const intro = page.getByLabel("Introduction");
  for (const n of [1, 2, 3]) { await intro.evaluate((el, k) => el.querySelectorAll("[data-chapter]")[k].scrollIntoView(), n); await expect.poll(async () => (await state(page)).view).toBe(`intro${n}`); }
  await page.getByRole("button", { name: "Explore the tree" }).click();
  await expect.poll(async () => (await state(page)).view).toBe("explore");

  // 2. advance the timeline and watch the tree grow
  await page.getByRole("button", { name: "4.5 Ga", exact: true }).click();
  await expect.poll(async () => branches(page).count()).toBeLessThan(5);
  const before = await branches(page).count();
  await page.getByRole("combobox", { name: /Speed/ }).selectOption("0.05");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.waitForTimeout(6000);
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  expect(await branches(page).count()).toBeGreaterThan(before + 5);

  // 3. jump to the dinosaurs
  await page.getByRole("button", { name: "Jump to the dinosaurs" }).click();
  await expect(page.locator(".clock")).toContainText("150 million years ago · Jurassic");
  await expect(page.locator('.branch[data-id="archaeopteryx"]')).toBeVisible();
  await expect(page.locator('.branch[data-id="aves"]')).toHaveCount(0); // crown birds not yet

  // 4. select theropods and follow the line to birds
  await page.locator('.branch[data-id="theropoda"]').click();
  await expect.poll(async () => (await state(page)).view).toBe("focus");
  const inspector = page.getByRole("complementary", { name: "Inspector" });
  await expect(inspector).toContainText("theropods");
  await expect(inspector).toContainText("233 million years to 228 million years ago");
  await inspector.locator("ul.mini").first().getByRole("button", { name: "coelurosaurs" }).click();
  await inspector.locator("ul.mini").first().getByRole("button", { name: "paravians" }).click();
  await inspector.locator("ul.mini").first().getByRole("button", { name: "birds and their closest relatives" }).click();
  await expect(inspector).toContainText("Avialae");

  // 5. trigger the K-Pg event and watch lineages collapse
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /Cretaceous–Paleogene \(K-Pg\)/ }).click();
  await expect.poll(async () => (await state(page)).view).toBe("extinction");
  await expect(page.getByText("Lineages collapsing…")).toBeVisible({ timeout: 5000 });
  await expect(page.getByText("Aftermath")).toBeVisible({ timeout: 8000 });
  await expect(inspector).toContainText("about 76%");
  await expect(inspector).toContainText("Lineages in this tree that end here (11)");
  await expect.poll(() => page.locator('.branch[data-id="tyrannosaurus"]').evaluate((e) => +getComputedStyle(e).opacity)).toBeLessThan(0.05);
  expect(+(await page.locator('.branch[data-id="aves"]').evaluate((e) => getComputedStyle(e).opacity))).toBeGreaterThan(0.9);

  // 6. open a modern bird and trace its ancestry backward
  await page.keyboard.press("Control+k");
  await page.getByPlaceholder(/Search taxa/).fill("house sparrow");
  await page.keyboard.press("Enter");
  await expect(inspector).toContainText("Passer domesticus");
  const crumbs = inspector.getByRole("list", { name: "Lineage, oldest first" });
  await expect(crumbs.getByRole("listitem")).toHaveCount(24);
  await expect(crumbs).toContainText("theropods");
  await expect(crumbs.getByRole("listitem").first()).toHaveText("all living things");
  await crumbs.getByRole("button", { name: "dinosaurs", exact: true }).click();
  await expect(inspector).toContainText("Dinosauria");
  await expect(inspector).toContainText("Langer et al. 2010");

  // deep link restores the selection
  await expect.poll(() => page.url()).toContain("sel=dinosauria");
  await ready(page, page.url().replace("http://127.0.0.1:8479", ""));
  await expect.poll(async () => (await state(page)).selected).toBe("dinosauria");
});
