import { expect, test, type Browser, type Page } from "@playwright/test";
import { signInAs } from "./support/auth";

// Warranties (0015a, decision of 12/07/2026). Truck 106 is not used by other tests.

const shown = (page: Page) => page.locator("main").filter({ visible: true });
const nav = (page: Page) => page.getByRole("navigation", { name: "Main", exact: true });

async function as(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await signInAs(page, email);
  return page;
}

const inYears = (n: number) => {
  const d = new Date();
  d.setFullYear(d.getFullYear() + n);
  return d.toISOString().slice(0, 10);
};

test("the shop adds a warranty, the work order warns and is marked as a warranty repair, then the warranty is voided", async ({ browser }) => {
  // A unique warranty # keeps a retry from tripping over the warranty an earlier attempt added.
  const number = `TR-${Date.now().toString().slice(-7)}`;
  const shop = await as(browser, "shop@lakesidefreight.test");
  await nav(shop).getByRole("link", { name: "Warranties" }).click();
  await expect(shop).toHaveURL(/\/maintenance\/warranties$/);
  // Seed: engine on 101 (active), base on 103 (expiring soon); the expired one on 102 under "Expired".
  await expect(shown(shop).getByTestId("warranty-Truck 101-engine")).toContainText("Active");
  await expect(shown(shop).getByTestId("warranty-Truck 103-base")).toContainText("Expiring soon");
  await shown(shop).getByRole("link", { name: /^Expired/ }).click();
  await expect(shown(shop).getByTestId("warranty-Truck 102-aftertreatment")).toContainText("Expired");

  await shown(shop).locator("summary", { hasText: "Add warranty" }).click();
  const add = shown(shop).getByRole("form", { name: "Add warranty" });
  await add.getByLabel("Truck or trailer").selectOption({ label: "Truck 106 · Peterbilt 579" });
  await add.getByLabel("Covers").selectOption("transmission");
  await add.getByLabel("Warranty # (optional)").fill(number);
  await add.getByLabel("Ends on (date)").fill(inYears(3));
  await add.getByLabel("Ends at (miles)").fill("600000");
  await add.getByLabel("Vendor").selectOption({ label: "Midwest Freightliner Dealer" });
  await add.getByRole("button", { name: "Add warranty" }).click();
  await expect(add.getByRole("status")).toHaveText("Warranty added.");
  await shown(shop).getByRole("link", { name: /^Active/ }).click();
  await expect(shown(shop).getByTestId("warranty-Truck 106-transmission").filter({ hasText: number })).toContainText("Active");

  // Opening a work order on the truck warns that it is under warranty.
  await shop.goto("/maintenance/new");
  await shop.getByLabel("Truck or trailer").selectOption({ label: "Truck 106 · Peterbilt 579" });
  const note = shop.getByRole("note", { name: "Under warranty" });
  await expect(note).toContainText(`Transmission · Midwest Freightliner Dealer #${number}`);
  const repair = shop.getByLabel("Warranty repair");
  await repair.selectOption((await repair.locator("option", { hasText: number }).getAttribute("value"))!);
  await shop.getByLabel("Claim # (optional)").fill("CLM-77");
  await shop.getByLabel("Done in house (our own mechanic)").check();
  await shop.getByLabel("Work to do").fill("Transmission slipping in 10th gear");
  await shop.getByRole("button", { name: "Open work order" }).click();
  await expect(shop).toHaveURL(/\/maintenance\/[0-9a-f-]{36}$/);
  await expect(shown(shop).getByTestId("wo-warranty")).toHaveText("Transmission · claim CLM-77");

  // The warranty lists its repairs, and is voided with a reason.
  await shown(shop).getByTestId("wo-warranty").getByRole("link", { name: "Transmission" }).click();
  await expect(shop.getByRole("heading", { name: /Transmission warranty/ })).toBeVisible({ timeout: 15_000 });
  await expect(shown(shop).getByText(number, { exact: true })).toBeVisible();
  await expect(shown(shop).getByRole("cell", { name: "Transmission slipping in 10th gear" })).toBeVisible();
  const voidForm = shown(shop).getByRole("form", { name: "Void warranty" });
  await voidForm.getByRole("button", { name: "Void warranty" }).click();
  await expect(voidForm.getByText("Say why it is voided")).toBeVisible();
  await voidForm.getByLabel("Why is it voided?").fill("Entered twice");
  await voidForm.getByRole("button", { name: "Void warranty" }).click();
  await expect(shown(shop).getByRole("note")).toContainText("Entered twice");
  await expect(shown(shop).getByRole("form", { name: "Edit warranty" })).toHaveCount(0);
});

test("a dispatcher sees warranties but cannot add them", async ({ browser }) => {
  const luis = await as(browser, "dispatch@lakesidefreight.test");
  await nav(luis).getByRole("link", { name: "Warranties" }).click();
  await expect(shown(luis).getByTestId("warranty-Truck 101-engine")).toBeVisible();
  await expect(shown(luis).locator("summary", { hasText: "Add warranty" })).toHaveCount(0);
});
