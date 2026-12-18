import { expect, test, type Browser, type Page } from "@playwright/test";
import { signInAs } from "./support/auth";

// Comments (0013b, decisions of 12/03/2026): on drivers, trucks, trailers and loads; everyone who sees the record can
// comment; only an owner deletes.

const shown = (page: Page) => page.locator("main").filter({ visible: true });

async function as(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await signInAs(page, email);
  return page;
}

async function comment(page: Page, text: string) {
  const form = shown(page).getByRole("form", { name: "Add comment" });
  await form.getByLabel("Comment").fill(text);
  await form.getByRole("button", { name: "Add comment" }).click();
  await expect(shown(page).getByTestId("comment").filter({ hasText: text })).toBeVisible();
  await expect(form.getByLabel("Comment")).toHaveValue("");
}

test("members comment on a driver; only the owner deletes", async ({ browser }) => {
  const text = `Called about the MVR ${Date.now().toString().slice(-6)}`;
  const luis = await as(browser, "dispatch@lakesidefreight.test");
  await luis.goto("/drivers?q=Carter");
  await shown(luis).getByRole("link", { name: "James Carter", exact: true }).click();
  await luis.waitForLoadState("networkidle");
  await comment(luis, text);
  const mine = shown(luis).getByTestId("comment").filter({ hasText: text });
  await expect(mine).toContainText("Luis Ortega");
  await expect(mine.getByRole("button", { name: "Delete comment" })).toHaveCount(0);

  const admin = await as(browser, "admin@lakesidefreight.test");
  await admin.goto(luis.url());
  await expect(shown(admin).getByTestId("comment").filter({ hasText: text })).toBeVisible();
  await expect(shown(admin).getByRole("button", { name: "Delete comment" })).toHaveCount(0);

  const owner = await as(browser, "owner@lakesidefreight.test");
  await owner.goto(luis.url());
  owner.once("dialog", (d) => d.accept());
  await shown(owner).getByTestId("comment").filter({ hasText: text }).getByRole("button", { name: "Delete comment" }).click();
  await expect(shown(owner).getByTestId("comment").filter({ hasText: text })).toHaveCount(0);
});

test("comments on trucks, trailers and loads", async ({ page }) => {
  const stamp = Date.now().toString().slice(-6);
  await signInAs(page, "dispatch@lakesidefreight.test");

  await page.goto("/trucks");
  await shown(page).getByTestId("truck-101").getByRole("link", { name: "101" }).click();
  await page.waitForLoadState("networkidle");
  await comment(page, `Truck note ${stamp}`);

  await page.goto("/trailers");
  await shown(page).getByTestId("trailer-5301").getByRole("link", { name: "5301" }).click();
  await page.waitForLoadState("networkidle");
  await comment(page, `Trailer note ${stamp}`);

  await page.goto("/loads?view=lazy&q=1010");
  await shown(page).getByTestId("load-1010").getByRole("link", { name: "1010" }).click();
  await page.waitForLoadState("networkidle");
  await comment(page, `Load note ${stamp}`);
});

test("a dispatcher doesn't see comments on another dispatcher's driver", async ({ browser }) => {
  const text = `Private to Luis's side ${Date.now().toString().slice(-6)}`;
  const luis = await as(browser, "dispatch@lakesidefreight.test");
  await luis.goto("/drivers?q=Hayes");
  await shown(luis).getByRole("link", { name: "William Hayes", exact: true }).click();
  await luis.waitForLoadState("networkidle");
  await comment(luis, text);

  const priya = await as(browser, "dispatch2@lakesidefreight.test");
  await priya.goto(luis.url());
  await expect(shown(priya).getByText(text)).toHaveCount(0);
});
