import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./support/auth";

// Tires (PRODUCT_SPEC.md §4.9, 0006c). Trailer 5310 has no tires in the seed and isn't used by other tests.

const shown = (page: Page) => page.locator("main").filter({ visible: true });

test("a tire's life: add as a spare, mount on a trailer, move, check tread, retread, scrap — all in its history", async ({ page }) => {
  const dot = `E2E${Date.now().toString().slice(-8)}`;
  await signInAs(page, "shop@lakesidefreight.test");

  await page.goto("/maintenance/tires");
  const add = shown(page).getByRole("form", { name: "Add tires" });
  await add.getByLabel("Brand").fill("Bridgestone");
  await add.getByLabel("Size").fill("11R22.5");
  await add.getByLabel("DOT code (optional)").fill(dot);
  await add.getByLabel("Cost each ($)").fill("415.00");
  await add.getByRole("button", { name: "Add as spares" }).click();
  await expect(shown(page).getByText("Tire added as a spare.")).toBeVisible();
  await expect(shown(page).getByTestId(`tire-${dot}`)).toContainText("Spare");

  // Mount it on trailer 5310, axle 1 left outer.
  await page.goto("/trailers");
  await page.getByTestId("trailer-5310").getByRole("link", { name: "5310" }).click();
  await shown(page).getByRole("navigation", { name: "Sections" }).getByRole("link", { name: "Maintenance" }).click();
  const slot = shown(page).getByTestId("tire-pos-T1-LO");
  await slot.getByLabel("Mount a tire on Axle 1 · left outer").click();
  const mount = slot.getByRole("form", { name: "Mount on Axle 1 · left outer" });
  const spare = mount.getByLabel("Spare tire");
  await spare.selectOption((await spare.locator("option", { hasText: dot }).getAttribute("value"))!);
  await mount.getByRole("button", { name: "Mount tire" }).click();
  await expect(shown(page).getByTestId("tire-pos-T1-LO")).toContainText(dot);

  // Its page: move it, check the tread, send it to retread, bring it back, scrap it.
  await shown(page).getByTestId("tire-pos-T1-LO").getByRole("link", { name: "Bridgestone" }).click();
  await page.waitForLoadState("networkidle");
  const move = shown(page).getByRole("form", { name: "Move tire" }).filter({ visible: true }).first();
  await move.getByLabel("To position").selectOption({ label: "Axle 2 · right outer" });
  await move.getByRole("button", { name: "Move tire" }).click();
  await expect(shown(page).getByText("Tire moved.")).toBeVisible();

  const tread = shown(page).getByRole("form", { name: "Tread check" }).filter({ visible: true }).first();
  await tread.getByLabel("Tread (32nds)").fill("4");
  await tread.getByRole("button", { name: "Save tread" }).click();
  await expect(shown(page).getByText("4/32 low")).toBeVisible();

  const remove = shown(page).getByRole("form", { name: "Remove tire" }).filter({ visible: true }).first();
  await remove.getByLabel("It goes").selectOption("retread");
  await remove.getByRole("button", { name: "Remove tire" }).click();
  await expect(shown(page).getByRole("heading", { name: /Bridgestone/ })).toContainText("At retread");

  const back = shown(page).getByRole("form", { name: "Back from retread" }).filter({ visible: true }).first();
  await back.getByLabel("Tread (32nds)").fill("20");
  await back.getByLabel("Cost ($)").fill("180");
  await back.getByRole("button", { name: "Save" }).click();
  await expect(shown(page).getByRole("heading", { name: /Bridgestone/ })).toContainText("Spare");

  const scrap = shown(page).getByRole("form", { name: "Scrap" }).filter({ visible: true }).first();
  await scrap.getByRole("button", { name: "Scrap tire" }).click();
  await expect(shown(page).getByRole("heading", { name: /Bridgestone/ })).toContainText("Scrapped");

  // Cost with the retread: $415 + $180; the history shows every step and both positions.
  await expect(shown(page).getByText("$595.00")).toBeVisible();
  const history = shown(page).getByTestId("tire-event");
  await expect(history).toHaveCount(7); // bought, mounted, rotated, tread check, removed, back from retread, scrapped
  await expect(history.nth(1)).toContainText("Trailer 5310, Axle 1 · left outer");
  await expect(history.nth(2)).toContainText("Axle 2 · right outer");
});

test("dispatchers see tires but can't change them", async ({ page }) => {
  await signInAs(page, "dispatch@lakesidefreight.test");
  await page.goto("/maintenance/tires");
  await expect(shown(page).getByTestId("tire-DOT0001X21")).toBeVisible();
  await expect(shown(page).getByRole("form", { name: "Add tires" })).toHaveCount(0);
  await shown(page).getByTestId("tire-DOT0001X21").getByRole("link").first().click();
  await expect(shown(page).getByRole("form", { name: "Move tire" })).toHaveCount(0);
});
