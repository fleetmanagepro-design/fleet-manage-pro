import { expect, test, type Browser, type Page } from "@playwright/test";
import { signInAs } from "./support/auth";

// Insurance policies (0017a). Seed: auto liability and cargo on every truck, physical damage expiring in 25 days
// without truck 104, last year's expired auto liability.

const shown = (page: Page) => page.locator("main").filter({ visible: true });
const nav = (page: Page) => page.getByRole("navigation", { name: "Main", exact: true });

async function as(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await signInAs(page, email);
  return page;
}

const inDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

test("admin adds a policy, puts units on it, takes one off, and voids it", async ({ browser }) => {
  // A unique policy # keeps a retry from tripping over the policy an earlier attempt added.
  const number = `TI-${Date.now().toString().slice(-7)}`;
  const admin = await as(browser, "admin@lakesidefreight.test");
  await nav(admin).getByRole("link", { name: "Insurance" }).click();
  await expect(admin).toHaveURL(/\/insurance$/);
  await expect(shown(admin).getByTestId("policy-GLM-AL-204511")).toContainText("Active");
  await expect(shown(admin).getByTestId("policy-GLM-PD-204512")).toContainText("Expiring soon");
  await expect(shown(admin).getByTestId("coverage-gaps")).toContainText("Truck 104 · no physical damage");
  await shown(admin).getByRole("link", { name: /^Expired/ }).click();
  await expect(shown(admin).getByTestId("policy-GLM-AL-188240")).toContainText("Expired");

  await shown(admin).locator("summary", { hasText: "Add policy" }).click();
  const add = shown(admin).getByRole("form", { name: "Add policy" });
  await add.getByLabel("Coverage").selectOption("trailer_interchange");
  await add.getByLabel("Insurance company").fill("Great Lakes Mutual");
  await add.getByLabel("Policy #").fill(number);
  await add.getByLabel("Expires").fill(inDays(365));
  await add.getByLabel("Limit (USD, optional)").fill("25,000");
  await add.getByLabel("Premium (optional)").fill("85");
  await add.getByLabel("Billed").selectOption("monthly");
  await add.getByRole("button", { name: "Add policy" }).click();

  // Lands on the new policy.
  await expect(admin).toHaveURL(/\/insurance\/[0-9a-f-]{36}$/);
  await expect(shown(admin).getByRole("heading", { name: /Trailer interchange/ })).toBeVisible({ timeout: 15_000 });
  await expect(shown(admin)).toContainText("$85.00 per month");
  await expect(shown(admin)).toContainText("No units on this policy.");

  const units = shown(admin).getByRole("form", { name: "Add units to policy" });
  await units.getByLabel("Truck 104", { exact: true }).check();
  await units.getByLabel("Trailer 5317", { exact: true }).check();
  await units.getByRole("button", { name: "Add to policy" }).click();
  await expect(units.getByRole("status")).toHaveText("2 units added.");
  const list = shown(admin).getByTestId("policy-units");
  await expect(list).toContainText("Truck 104");
  await expect(list).toContainText("Trailer 5317");

  await list.getByRole("form", { name: "Take Trailer 5317 off the policy" }).getByRole("button", { name: "Take off" }).click();
  await expect(list).not.toContainText("Trailer 5317");
  await shown(admin).getByText(/^Taken off \(1\)/).click();
  await expect(shown(admin).getByTestId("policy-units-history")).toContainText("Trailer 5317");

  // The truck's page lists the policy and still says what it is missing.
  await list.getByRole("link", { name: "Truck 104" }).click();
  await expect(admin).toHaveURL(/\/trucks\/[0-9a-f-]{36}$/);
  const card = shown(admin).getByTestId("asset-insurance");
  await expect(card).toContainText("Not on a physical damage policy in force.");
  await expect(card).toContainText("Auto liability");
  await expect(card).toContainText("Trailer interchange");

  // Void it: kept, read-only.
  await admin.goBack();
  const voidForm = shown(admin).getByRole("form", { name: "Void policy" });
  await voidForm.getByLabel("Why is it voided?").fill("Test entry");
  await voidForm.getByRole("button", { name: "Void policy" }).click();
  await expect(shown(admin).getByRole("note")).toContainText("Test entry");
  await expect(shown(admin).getByRole("form", { name: "Edit policy" })).toHaveCount(0);
});

test("roles without insurance permissions don't see policies", async ({ browser }) => {
  const shop = await as(browser, "shop@lakesidefreight.test");
  await expect(nav(shop).getByRole("link", { name: "Trucks" }).first()).toBeVisible();
  await expect(nav(shop).getByRole("link", { name: "Insurance" })).toHaveCount(0);
  await shop.goto("/insurance");
  await expect(shop.getByText("This page could not be found.")).toBeVisible();
  await shop.goto("/trucks");
  await shown(shop).getByRole("link", { name: "104", exact: true }).first().click();
  await expect(shop).toHaveURL(/\/trucks\/[0-9a-f-]{36}$/);
  await expect(shown(shop).getByRole("heading", { name: /Truck 104/ })).toBeVisible();
  await expect(shown(shop).getByTestId("asset-insurance")).toHaveCount(0);
});
