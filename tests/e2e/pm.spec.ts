import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./support/auth";

// Preventive maintenance (PRODUCT_SPEC.md §4.9, 0006b). Truck 108 has no PM recorded in the seed;
// trailer 5317's brake service is overdue. Neither is used by other tests' PM or work orders.

const shown = (page: Page) => page.locator("main").filter({ visible: true });

test("record a past service: truck 108 goes from no history to OK", async ({ page }) => {
  await signInAs(page, "shop@lakesidefreight.test");
  await page.goto("/maintenance/pm?state=no_history");
  const row = shown(page).getByTestId("pm-Truck 108-Oil & filter service");
  await expect(row).toContainText("No service recorded");
  await row.getByLabel("Record service for Truck 108 Oil & filter service").first().click();
  const form = row.getByRole("form", { name: "Record service for Truck 108 Oil & filter service" });
  await form.getByRole("button", { name: "Save" }).click();
  // Now recorded, it leaves the "no service recorded" list.
  await expect(row).toHaveCount(0);

  await page.goto("/maintenance/pm");
  await expect(shown(page).getByTestId("pm-Truck 108-Oil & filter service")).toContainText("OK");
});

test("an overdue service is cleared by closing a preventive work order opened from the PM schedule", async ({ page }) => {
  await signInAs(page, "shop@lakesidefreight.test");
  await page.goto("/maintenance/pm?state=overdue");
  const row = shown(page).getByTestId("pm-Trailer 5317-Brake & wheel-end service");
  await expect(row).toContainText("Overdue");
  await row.getByRole("link", { name: "Open work order" }).click();

  // The form arrives with the trailer, Preventive and the PM service filled in.
  await expect(page.getByLabel("Truck or trailer", { exact: true }).locator("option:checked")).toHaveText("Trailer 5317");
  await expect(page.getByLabel("Type", { exact: true })).toHaveValue("preventive");
  await expect(page.getByLabel("PM service (optional)").locator("option:checked")).toHaveText("Brake & wheel-end service");
  await page.getByLabel("Done in house (our own mechanic)").check();
  await page.getByLabel("Work to do").fill("Brake & wheel-end service");
  await page.getByRole("button", { name: "Open work order" }).click();
  await expect(page).toHaveURL(/\/maintenance\/[0-9a-f-]{36}$/);
  await page.waitForLoadState("networkidle");
  await shown(page).getByRole("form", { name: "Close work order" }).getByRole("button", { name: "Close work order" }).click();
  await expect(shown(page).getByRole("heading", { name: /^WO-\d+/ })).toContainText("Closed");

  await page.goto("/maintenance/pm");
  const after = shown(page).getByTestId("pm-Trailer 5317-Brake & wheel-end service");
  await expect(after).toContainText("OK");
  await expect(after.getByRole("link", { name: "work order", exact: true })).toBeVisible();
});

test("a new PM service reaches every truck; turning it off hides it", async ({ page }) => {
  const name = `Test service ${Date.now()}`;
  await signInAs(page, "shop@lakesidefreight.test");
  await page.goto("/maintenance/pm/templates");
  const add = shown(page).getByRole("form", { name: "Add a PM service" });
  await add.getByLabel("Service").fill(name);
  await add.getByLabel("For").selectOption("truck");
  await add.getByLabel("or (days)").fill("30");
  await add.getByRole("button", { name: "Add service" }).click();
  await expect(shown(page).getByTestId(`pm-template-${name}`)).toBeVisible();

  await page.goto("/maintenance/pm");
  // every truck (other tests may add trucks meanwhile, so check two seeded ones rather than a count)
  for (const unit of ["101", "112"]) await expect(shown(page).getByTestId(`pm-Truck ${unit}-${name}`)).toBeVisible();

  await page.goto("/maintenance/pm/templates");
  await shown(page).getByRole("button", { name: `Turn off ${name}` }).click();
  await expect(shown(page).getByRole("button", { name: `Turn on ${name}` })).toBeVisible();
  await page.goto("/maintenance/pm");
  await expect(shown(page).getByRole("cell", { name: new RegExp(name) })).toHaveCount(0);
});
