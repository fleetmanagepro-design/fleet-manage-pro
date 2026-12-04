import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./support/auth";

// Work orders (PRODUCT_SPEC.md §4.9, decisions of 11/30/2026). Truck 105 is not used by other tests.

const nav = (page: Page) => page.getByRole("navigation", { name: "Main" });
const shown = (page: Page) => page.locator("main").filter({ visible: true });

test("maintenance opens a work order with a new vendor, adds lines, closes it; the truck goes in and out of the shop", async ({ page }) => {
  const vendor = `Will County Truck Repair ${Date.now()}`;
  await signInAs(page, "shop@lakesidefreight.test");
  // Fleet → Services → Work orders (12/04/2026 menu)
  await nav(page).getByRole("button", { name: "Services" }).click();
  await nav(page).getByRole("link", { name: "Work orders" }).click();
  await page.getByRole("link", { name: "New work order" }).click();

  // exact labels: the list page stays mounted (hidden) with "Filter by …" selects
  await page.getByLabel("Truck or trailer", { exact: true }).selectOption({ label: "Truck 105 · Kenworth T680" });
  await page.getByLabel("Type", { exact: true }).selectOption("repair");
  // The vendor isn't on the list yet: add it without leaving the form.
  await page.getByRole("button", { name: "Add vendor" }).click();
  const newVendor = page.getByRole("group", { name: "New vendor" });
  await newVendor.getByLabel("Vendor name").fill(vendor);
  await newVendor.getByLabel("City (optional)").fill("Joliet");
  await newVendor.getByRole("button", { name: "Save vendor" }).click();
  await expect(page.getByLabel("Vendor", { exact: true })).toHaveValue(/[0-9a-f-]{36}/);
  await expect(page.getByLabel("Vendor", { exact: true }).locator("option:checked")).toHaveText(vendor);
  await page.getByLabel("Work to do").fill("Air leak at rear brake chamber");
  await page.getByRole("button", { name: "Open work order" }).click();

  await expect(page).toHaveURL(/\/maintenance\/[0-9a-f-]{36}$/);
  const main = shown(page);
  await expect(main.getByRole("heading", { name: /^WO-\d+/ })).toContainText("Open");
  await expect(main.getByText(vendor).first()).toBeVisible();
  const number = (await main.getByRole("heading", { name: /^WO-\d+/ }).textContent())!.match(/WO-\d+/)![0];

  // Lines: 2 × $48.75 + 1.5 h × $125.00 + $19.99 = $304.99
  const addLine = main.getByRole("form", { name: "Add line" });
  const line = async (type: string, description: string, qty: string, cost: string) => {
    await addLine.getByLabel("Line").selectOption(type);
    await addLine.getByLabel("Description").fill(description);
    await addLine.getByLabel("Qty").fill(qty);
    await addLine.getByLabel("Unit cost ($)").fill(cost);
    await addLine.getByRole("button", { name: "Add line" }).click();
    await expect(main.getByRole("cell", { name: description, exact: true })).toBeVisible();
  };
  await line("part", "Brake chamber 30/30", "2", "48.75");
  await line("labor", "Brake job, 1.5 h", "1.5", "125");
  await line("fee", "Shop supplies", "1", "19.99");
  await expect(main.getByTestId("wo-total")).toHaveText("$304.99");

  // While open, truck 105 is in the shop.
  await page.goto("/trucks");
  await expect(page.getByTestId("truck-105")).toContainText("In shop");
  await page.goBack();

  const close = shown(page).getByRole("form", { name: "Close work order" });
  await close.getByRole("button", { name: "Close work order" }).click();
  await expect(shown(page).getByRole("heading", { name: number })).toContainText("Closed");
  await expect(shown(page).getByRole("form", { name: "Add line" })).toHaveCount(0); // closed is read-only

  // The truck is back and its Maintenance tab shows the cost.
  await page.goto("/trucks");
  await expect(page.getByTestId("truck-105")).toContainText("Active");
  await page.getByTestId("truck-105").getByRole("link", { name: "105" }).click();
  await shown(page).getByRole("navigation", { name: "Sections" }).getByRole("link", { name: "Maintenance" }).click();
  await expect(shown(page).getByTestId(`wo-${number}`)).toContainText("$304.99");
  await expect(shown(page).getByTestId("asset-maint-Maintenance cost")).not.toHaveText("$0.00");

  // Void it again so the truck's history is clean for the next run; the record stays.
  await shown(page).getByTestId(`wo-${number}`).getByRole("link", { name: number }).click();
  const voidForm = shown(page).getByRole("form", { name: "Void work order" });
  await voidForm.getByLabel("Reason").fill("Test run");
  page.once("dialog", (d) => d.accept());
  await voidForm.getByRole("button", { name: "Void work order" }).click();
  await expect(shown(page).getByRole("heading", { name: number })).toContainText("Voided");
  await expect(shown(page).getByText("Test run")).toBeVisible();
});

test("dispatchers see maintenance but can't open work orders", async ({ page }) => {
  await signInAs(page, "dispatch@lakesidefreight.test");
  // Fleet → Services → Work orders (12/04/2026 menu)
  await nav(page).getByRole("button", { name: "Services" }).click();
  await nav(page).getByRole("link", { name: "Work orders" }).click();
  await expect(page.getByRole("heading", { name: "Maintenance", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "New work order" })).toHaveCount(0);
  await page.goto("/maintenance/new");
  await expect(page.getByText("This page could not be found.")).toBeVisible();
});
