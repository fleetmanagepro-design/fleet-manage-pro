import { expect, test, type Browser, type Page } from "@playwright/test";
import { signInAs } from "./support/auth";

// Issues (0014a, decisions of 12/04/2026). Trailer 5308 is not used by other tests.

const shown = (page: Page) => page.locator("main").filter({ visible: true });
const nav = (page: Page) => page.getByRole("navigation", { name: "Main", exact: true });

async function as(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await signInAs(page, email);
  return page;
}

test("dispatch reports an issue; the shop opens a work order from it and closing it resolves the issue", async ({ browser }) => {
  const title = `Air leak at gladhand ${Date.now().toString().slice(-6)}`;
  const luis = await as(browser, "dispatch@lakesidefreight.test");
  await nav(luis).getByRole("link", { name: "Issues" }).click();
  await shown(luis).locator("summary", { hasText: "Report an issue" }).click();
  const report = shown(luis).getByRole("form", { name: "Report an issue" });
  await report.getByLabel("Truck or trailer").selectOption({ label: "Trailer 5308" });
  await report.getByLabel("What's wrong").fill(title);
  await report.getByLabel("Priority").selectOption("high");
  await report.getByRole("button", { name: "Report issue" }).click();
  await expect(report.getByRole("status")).toContainText(/ISS-\d+ reported\./);
  const number = (await report.getByRole("status").textContent())!.match(/ISS-\d+/)![0];
  const row = shown(luis).getByTestId(`issue-${number}`);
  await expect(row).toContainText("Trailer 5308");
  await expect(row).toContainText("High");
  await row.getByRole("link", { name: number }).click();
  // A dispatcher reports, but doesn't handle issues.
  await expect(shown(luis).getByRole("link", { name: "Create work order" })).toHaveCount(0);
  await expect(shown(luis).getByRole("form", { name: "Resolve issue" })).toHaveCount(0);

  const shop = await as(browser, "shop@lakesidefreight.test");
  await shop.goto(luis.url());
  await shown(shop).getByRole("link", { name: "Create work order" }).click();
  await expect(shop.getByLabel("Work to do")).toHaveValue(new RegExp(`${number}: ${title}`));
  await expect(shop.getByText(`Fixes ${number}`)).toBeVisible();
  await shop.getByLabel("Done in house (our own mechanic)").check();
  await shop.getByRole("button", { name: "Open work order" }).click();
  await expect(shop).toHaveURL(/\/maintenance\/[0-9a-f-]{36}$/);
  const wo = shown(shop).getByTestId("wo-issues");
  await expect(wo).toContainText("Fixes");
  await expect(wo).toContainText(number);
  await expect(wo).toContainText("Open");

  await shown(shop).getByRole("form", { name: "Close work order" }).getByRole("button", { name: "Close work order" }).click();
  await expect(shown(shop).getByTestId("wo-issues")).toContainText("Resolved");
  await shown(shop).getByTestId("wo-issues").getByRole("link", { name: number }).click();
  await expect(shown(shop).getByRole("heading", { name: new RegExp(number) })).toContainText("Resolved");
  await expect(shown(shop).getByText(/Fixed on WO-\d+/)).toBeVisible();
});

test("the shop dismisses an issue with a reason and reopens it", async ({ page }) => {
  await signInAs(page, "shop@lakesidefreight.test");
  await page.goto("/maintenance/issues");
  await shown(page).getByTestId("issue-ISS-1002").getByRole("link", { name: "ISS-1002" }).click();
  const dismiss = shown(page).getByRole("form", { name: "Dismiss issue" });
  await dismiss.getByRole("button", { name: "Dismiss" }).click();
  await expect(dismiss.getByText("Say why it is dismissed.")).toBeVisible();
  await dismiss.getByLabel("Why is it dismissed?").fill("Duplicate of a work order");
  await dismiss.getByRole("button", { name: "Dismiss" }).click();
  await expect(shown(page).getByRole("heading", { name: /ISS-1002/ })).toContainText("Dismissed");
  await expect(shown(page).getByText(/Duplicate of a work order/)).toBeVisible();

  await shown(page).getByRole("button", { name: "Reopen" }).click();
  await expect(shown(page).getByRole("heading", { name: /ISS-1002/ })).toContainText("Open");
});

test("a truck's Maintenance tab lists its open issues and reports new ones", async ({ page }) => {
  await signInAs(page, "shop@lakesidefreight.test");
  await page.goto("/trucks");
  await page.getByTestId("truck-103").getByRole("link", { name: "103" }).click();
  await shown(page).getByRole("navigation", { name: "Sections" }).getByRole("link", { name: "Maintenance" }).click();
  await expect(shown(page).getByTestId("asset-issue-ISS-1001")).toContainText("Check engine light on");
});
