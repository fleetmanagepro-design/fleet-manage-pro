import { expect, test } from "@playwright/test";
import { signInAs } from "./support/auth";

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

test("accounting adds a driver with a default truck and pay rules", async ({ page }) => {
  const last = `Tester${Date.now().toString().slice(-6)}`;
  await signInAs(page, "accounting@lakesidefreight.test");
  await page.getByRole("link", { name: "Drivers" }).click();
  await page.getByRole("link", { name: "Add driver" }).click();

  await page.getByLabel("First name").fill("Ana");
  await page.getByLabel("Last name").fill(last);
  await page.getByLabel("CDL number").fill(`x${Date.now().toString().slice(-8)}`);
  await page.getByRole("button", { name: "Add driver" }).click();
  await expect(page.getByText("Choose the state that issued the CDL")).toBeVisible();

  await page.getByLabel("CDL state").selectOption("IN");
  await page.getByLabel("Class", { exact: true }).selectOption("A");
  await page.getByLabel("CDL expires").fill(inDays(45));
  await page.getByLabel("Medical card expires").fill(inDays(400));
  await page.getByLabel("Default truck").selectOption({ label: "110" });
  await page.getByRole("button", { name: "Add driver" }).click();

  await expect(page.getByRole("heading", { name: new RegExp(`Ana ${last}`) })).toBeVisible();
  await expect(page.getByTestId("compliance-cdl")).toContainText("Due in 45 days");
  await expect(page.getByText("No pay rule yet.")).toBeVisible();

  // Pay rule in effect from today (the form defaults to today in the company's time zone)
  const today = await page.getByLabel("Effective from").inputValue();
  const later = new Date(Date.parse(`${today}T12:00:00Z`) + 30 * 86_400_000).toISOString().slice(0, 10);
  await expect(page.getByLabel("How this driver is paid")).toHaveValue("per_mile"); // company driver by default
  await page.getByLabel("Rate per mile (USD)").fill("0.60");
  await page.getByRole("button", { name: "Add pay rule" }).click();
  await expect(page.getByText("Pay rule added.")).toBeVisible();
  await expect(page.getByText("$0.60/mi on loaded miles")).toBeVisible();

  // An upcoming percent rule can be removed; the current one can't
  await page.getByLabel("How this driver is paid").selectOption("percent");
  await page.getByLabel("Effective from").fill(later);
  await page.getByLabel("Company fee (%)").fill("15");
  await page.getByRole("button", { name: "Add pay rule" }).click();
  await expect(page.getByText("Owner-operator · 15% company fee (keeps 85% of load value)")).toBeVisible();
  await expect(page.getByTestId(`pay-rule-${later}`)).toContainText("Upcoming");
  await expect(page.getByTestId(`pay-rule-${today}`).getByRole("button", { name: "Remove" })).toHaveCount(0);

  page.once("dialog", (d) => d.accept());
  await page.getByTestId(`pay-rule-${later}`).getByRole("button", { name: "Remove" }).click();
  await expect(page.getByTestId(`pay-rule-${later}`)).toHaveCount(0);

  // The truck shows its driver
  await page.getByRole("link", { name: "110" }).filter({ visible: true }).click();
  await expect(page.getByRole("link", { name: `Ana ${last}` })).toBeVisible();
});

test("dispatcher sees drivers but never pay", async ({ page }) => {
  await signInAs(page, "dispatch@lakesidefreight.test");
  await page.goto("/drivers");
  await expect(page.getByRole("link", { name: "Add driver" })).toHaveCount(0);
  // seed: Robert Hill's CDL is due within 30 days, William Hayes's has expired
  await expect(page.getByTestId("driver-Hill-Robert")).toContainText("Due soon");
  await expect(page.getByTestId("driver-Hayes-William")).toContainText("Expired");

  await page.getByTestId("driver-Carter-James").getByRole("link", { name: "James Carter" }).click();
  await expect(page.getByRole("heading", { name: /James Carter/ })).toBeVisible();
  await expect(page.getByText("Pay", { exact: true })).toHaveCount(0);
  await expect(page.getByText(/\/mi on/)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Edit" })).toHaveCount(0);

  await page.goto("/drivers");
  await page.getByTestId("driver-Hayes-William").getByRole("link", { name: "William Hayes" }).click();
  await expect(page.getByText("Can't be dispatched until renewed")).toBeVisible();
});

test("viewer has no access to drivers", async ({ page }) => {
  await signInAs(page, "viewer@lakesidefreight.test");
  await expect(page.getByRole("link", { name: "Drivers" })).toHaveCount(0);
  await page.goto("/drivers");
  await expect(page.getByText("This page could not be found.")).toBeVisible();
});

test("owner sees current and upcoming pay for a driver with a raise scheduled", async ({ page }) => {
  await signInAs(page, "owner@lakesidefreight.test");
  await page.goto("/drivers");
  await page.getByTestId("driver-Carter-James").getByRole("link", { name: "James Carter" }).click();
  await expect(page.getByText("$0.58/mi on loaded miles")).toBeVisible();
  await expect(page.getByText("$0.60/mi on loaded miles")).toBeVisible();
  await expect(page.getByText("Annual raise")).toBeVisible();
});

// Qualification file (0012a, decisions of 12/03/2026)
test("the qualification file: driving, endorsements, restrictions and the yearly checks", async ({ page }) => {
  const last = `Qual${Date.now().toString().slice(-6)}`;
  await signInAs(page, "accounting@lakesidefreight.test");
  await page.goto("/drivers/new");
  await page.getByLabel("First name").fill("Rita");
  await page.getByLabel("Last name").fill(last);
  await page.getByLabel("Driving").selectOption("regional");
  // W-2 / 1099 (0012b): a new driver starts as W-2 and follows the type to 1099 for owner-operators.
  await expect(page.getByLabel("W-2 / 1099")).toHaveValue("w2");
  await page.getByLabel("Driver type").selectOption("owner_operator");
  await expect(page.getByLabel("W-2 / 1099")).toHaveValue("1099");
  await page.getByLabel("CDL expires").fill(inDays(700));
  await page.getByLabel("Medical card expires").fill(inDays(300));
  await page.getByRole("checkbox", { name: "H Hazmat" }).check();
  await page.getByRole("checkbox", { name: "T Doubles / triples" }).check();
  await page.getByRole("checkbox", { name: "L No air brakes" }).check();
  await page.getByLabel("Last MVR").fill(inDays(-400));
  await page.getByLabel("Last Clearinghouse query").fill(inDays(-340));
  await page.getByLabel("PSP report").fill(inDays(30));
  await page.getByRole("button", { name: "Add driver" }).click();
  // A check can't be in the future; the ticked boxes survive the error.
  await expect(page.getByText("This date can't be in the future")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "H Hazmat" })).toBeChecked();
  await page.getByLabel("PSP report").fill(inDays(-5));
  await page.getByRole("button", { name: "Add driver" }).click();

  await expect(page.getByRole("heading", { name: new RegExp(`Rita ${last}`) })).toBeVisible();
  await expect(page.getByText("Owner-operator · 1099 · Regional")).toBeVisible();
  await expect(page.getByText("H – Hazmat, T – Doubles / triples")).toBeVisible();
  await expect(page.getByText("L – No air brakes")).toBeVisible();
  // The MVR is a year old: expired. Clearinghouse is due within 30 days. Hazmat has no expiry entered yet.
  await expect(page.getByTestId("compliance-mvr")).toContainText("Expired");
  await expect(page.getByTestId("compliance-clearinghouse")).toContainText("Due in");
  await expect(page.getByTestId("compliance-hazmat")).toBeVisible();
  // Only an expired CDL or medical card blocks dispatching.
  await expect(page.getByText("Can't be dispatched until renewed")).toHaveCount(0);
});
