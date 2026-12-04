import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./support/auth";

// Menu (12/04/2026): Safety keeps drivers, trucks and trailers; Fleet has its own menu with Assets (the same truck and
// trailer pages), Services, Tires and Vendors.

const nav = (page: Page) => page.getByRole("navigation", { name: "Main", exact: true });
const shown = (page: Page) => page.locator("main").filter({ visible: true });

test("the Fleet menu opens submenus and marks the page you're on", async ({ page }) => {
  await signInAs(page, "shop@lakesidefreight.test");
  const services = nav(page).getByRole("button", { name: "Services" });
  await expect(services).toHaveAttribute("aria-expanded", "false");
  await services.click();
  await nav(page).getByRole("group", { name: "Services" }).getByRole("link", { name: "PM schedule" }).click();
  await expect(page).toHaveURL(/\/maintenance\/pm$/);
  await expect(nav(page).getByRole("link", { name: "PM schedule" })).toHaveAttribute("aria-current", "page");
  await expect(nav(page).getByRole("link", { name: "Work orders" })).not.toHaveAttribute("aria-current", "page");

  // Tires is its own entry; Work orders is not marked on it.
  await nav(page).getByRole("link", { name: "Tires" }).click();
  await expect(nav(page).getByRole("link", { name: "Tires" })).toHaveAttribute("aria-current", "page");
  await expect(nav(page).getByRole("link", { name: "Work orders" })).not.toHaveAttribute("aria-current", "page");

  // Assets → Trucks is the same page as Safety → Trucks.
  await nav(page).getByRole("button", { name: "Assets" }).click();
  await nav(page).getByRole("group", { name: "Assets" }).getByRole("link", { name: "Trucks" }).click();
  await expect(page).toHaveURL(/\/trucks$/);
  await expect(nav(page).getByRole("button", { name: "Assets" })).toHaveAttribute("aria-expanded", "true");
});

test("vendors: what was spent where, add and edit", async ({ page }) => {
  const name = `E2E Diesel Shop ${Date.now().toString().slice(-6)}`;
  await signInAs(page, "shop@lakesidefreight.test");
  await nav(page).getByRole("link", { name: "Vendors" }).click();
  await expect(shown(page).getByRole("heading", { name: "Maintenance" })).toBeVisible();

  await shown(page).locator("summary", { hasText: "Add vendor" }).click();
  const add = shown(page).getByRole("form", { name: "Add vendor" });
  await add.getByLabel("Name").fill(name);
  await add.getByLabel("City (optional)").fill("Joliet");
  await add.getByLabel("State").selectOption("IL");
  await add.getByRole("button", { name: "Add vendor" }).click();
  const row = shown(page).getByTestId(`vendor-${name}`);
  await expect(row).toContainText("Joliet, IL");
  await expect(row).toContainText("0 work orders");
  await expect(row).toContainText("Spent $0.00");

  await row.getByText("Edit").click();
  const edit = row.getByRole("form", { name: `Edit ${name}` });
  await edit.getByLabel("Phone (optional)").fill("(815) 555-0199");
  await edit.getByRole("button", { name: "Save" }).click();
  await expect(shown(page).getByTestId(`vendor-${name}`)).toContainText("(815) 555-0199");

  // The count links to the vendor's work orders.
  await shown(page).getByTestId(`vendor-${name}`).getByRole("link", { name: "0 work orders" }).click();
  await expect(page).toHaveURL(/\/maintenance\?vendor=[0-9a-f-]{36}$/);
});

test("Inspections has its place in the menu and says it isn't built yet", async ({ page }) => {
  await signInAs(page, "dispatch@lakesidefreight.test");
  await nav(page).getByRole("link", { name: "Inspections" }).click();
  await expect(page).toHaveURL(/\/maintenance\/inspections$/);
  await expect(shown(page).getByText("Inspections — not built yet")).toBeVisible();
});
