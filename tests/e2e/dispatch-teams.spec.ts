import { expect, test, type Browser, type Page } from "@playwright/test";
import { signInAs } from "./support/auth";

// Dispatch visibility (PRODUCT_SPEC.md §4.4a, 0011a). Seed: Priya (dispatch2@) has the Reed team on truck 105, Susan Coleman
// on 112 has no dispatcher, Luis (dispatch@) has everyone else; Carla (teamlead@) leads Team North = Luis + Priya.

// These tests change who is on which team, so they run one after another.
test.describe.configure({ mode: "serial" });

const shown = (page: Page) => page.locator("main").filter({ visible: true });

async function as(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await signInAs(page, email);
  return page;
}

async function openDriver(page: Page, name: string) {
  await page.goto(`/drivers?q=${encodeURIComponent(name)}`);
  await shown(page).getByRole("link", { name, exact: true }).click();
  await expect(shown(page).getByRole("heading", { name })).toBeVisible();
  await page.waitForLoadState("networkidle");
}

async function setDispatcher(page: Page, label: string) {
  const form = shown(page).getByRole("form", { name: "Dispatcher" });
  await form.getByLabel("Dispatcher").selectOption({ label });
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form.getByText("Dispatcher saved.")).toBeVisible();
}

test("a dispatcher sees only their own drivers and trucks, and every trailer", async ({ page }) => {
  await signInAs(page, "dispatch@lakesidefreight.test");
  await page.goto("/drivers");
  await expect(shown(page).getByTestId("driver-Carter-James")).toBeVisible();
  await expect(shown(page).getByTestId("driver-Reed-Michael")).toHaveCount(0);
  await expect(shown(page).getByLabel("Filter by dispatcher")).toHaveCount(0);

  await page.goto("/trucks");
  await expect(shown(page).getByTestId("truck-101")).toBeVisible();
  await expect(shown(page).getByTestId("truck-105")).toHaveCount(0);
  await page.goto("/trailers");
  await expect(shown(page).getByTestId("trailer-5301")).toBeVisible();

  // Not even by the address.
  const owner = await (await page.context().browser()!.newContext()).newPage();
  await signInAs(owner, "owner@lakesidefreight.test");
  await openDriver(owner, "Michael Reed");
  const url = owner.url();
  await page.goto(url);
  await expect(shown(page).getByRole("heading", { name: "Michael Reed" })).toHaveCount(0);
});

test("the admin gives a driver to a dispatcher, the team leader moves them inside the team", async ({ browser }) => {
  const admin = await as(browser, "admin@lakesidefreight.test");
  await openDriver(admin, "Susan Coleman");
  await setDispatcher(admin, "Priya Nair");

  const priya = await as(browser, "dispatch2@lakesidefreight.test");
  await priya.goto("/drivers");
  await expect(shown(priya).getByTestId("driver-Coleman-Susan")).toContainText("Priya Nair");
  await priya.goto("/trucks");
  await expect(shown(priya).getByTestId("truck-112")).toBeVisible();
  // A plain dispatcher can't move drivers.
  await openDriver(priya, "Susan Coleman");
  await expect(shown(priya).getByRole("form", { name: "Dispatcher" })).toHaveCount(0);

  const carla = await as(browser, "teamlead@lakesidefreight.test");
  await carla.goto("/drivers");
  await expect(shown(carla).getByTestId("driver-Carter-James")).toBeVisible();
  await expect(shown(carla).getByTestId("driver-Reed-Michael")).toBeVisible();
  await openDriver(carla, "Susan Coleman");
  const choices = await shown(carla).getByRole("form", { name: "Dispatcher" }).getByRole("option").allTextContents();
  expect(choices.sort()).toEqual(["Carla Mendes", "Luis Ortega", "Priya Nair"]);
  await setDispatcher(carla, "Luis Ortega");

  const luis = await as(browser, "dispatch@lakesidefreight.test");
  await luis.goto("/drivers?dispatcher=");
  await expect(shown(luis).getByTestId("driver-Coleman-Susan")).toContainText("Luis Ortega");

  // Back as it was seeded.
  await admin.reload();
  await setDispatcher(admin, "No dispatcher");
  await admin.goto("/drivers?dispatcher=none");
  await expect(shown(admin).getByTestId("driver-Coleman-Susan")).toBeVisible();
  await expect(shown(admin).getByTestId("driver-Carter-James")).toHaveCount(0);
});

test("owners and admins manage dispatch teams", async ({ page }) => {
  const name = `E2E team ${Date.now().toString().slice(-6)}`;
  await signInAs(page, "admin@lakesidefreight.test");
  // Dispatch teams is a tab of Members (12/02/2026), not a menu item of its own.
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Dispatch teams" })).toHaveCount(0);
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Members" }).click();
  await shown(page).getByRole("navigation", { name: "Members sections" }).getByRole("link", { name: "Dispatch teams" }).click();
  await expect(page).toHaveURL(/\/settings\/members\/teams$/);
  await page.goto("/settings/dispatch-teams"); // the old address still works
  await expect(page).toHaveURL(/\/settings\/members\/teams$/);
  await expect(shown(page).getByTestId("team-Team North").getByTestId("team-member")).toHaveCount(2);

  const create = shown(page).getByRole("form", { name: "New team" });
  await create.getByLabel("Team name").fill(name);
  await create.getByLabel("Leader").selectOption({ label: "Victor Salas" });
  await create.getByRole("button", { name: "Create team" }).click();
  const team = shown(page).getByTestId(`team-${name}`);
  await expect(team).toContainText("Leader: Victor Salas");

  await team.getByLabel(`Dispatcher to add to ${name}`).selectOption({ label: "Grace Holloway" });
  await team.getByRole("button", { name: "Add", exact: true }).click();
  await expect(team.getByTestId("team-member")).toHaveText(["Grace HollowayRelease"]);
  await team.getByRole("button", { name: "Release Grace Holloway from the team" }).click();
  await expect(team.getByTestId("team-member")).toHaveCount(0);

  page.once("dialog", (d) => d.accept());
  await team.getByRole("button", { name: "Delete team" }).click();
  await expect(shown(page).getByTestId(`team-${name}`)).toHaveCount(0);
});

test("a plain dispatcher doesn't see the teams screen", async ({ page }) => {
  await signInAs(page, "dispatch@lakesidefreight.test");
  await expect(page.getByRole("link", { name: "Dispatch teams" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "My team" })).toHaveCount(0);
  await page.goto("/settings/members/teams");
  await expect(page.getByText("This page could not be found.")).toBeVisible();
});

test("a dispatcher on a team can't be taken by another leader until released", async ({ browser }) => {
  const south = `E2E south ${Date.now().toString().slice(-6)}`;
  const admin = await as(browser, "admin@lakesidefreight.test");
  await admin.goto("/settings/members/teams");
  const create = shown(admin).getByRole("form", { name: "New team" });
  await create.getByLabel("Team name").fill(south);
  await create.getByLabel("Leader").selectOption({ label: "Victor Salas" });
  await create.getByRole("button", { name: "Create team" }).click();
  await expect(shown(admin).getByTestId(`team-${south}`)).toBeVisible();

  // Victor leads the new team: Priya is on Team North, so he can't pick her.
  const victor = await as(browser, "fleetmanager@lakesidefreight.test");
  await victor.getByRole("link", { name: "My team" }).click();
  await expect(shown(victor).getByRole("heading", { name: "My team" })).toBeVisible();
  const add = shown(victor).getByLabel(`Dispatcher to add to ${south}`);
  await expect(add.getByRole("option", { name: "Priya Nair" })).toHaveCount(0);
  await expect(shown(victor).getByRole("form", { name: "New team" })).toHaveCount(0);

  // Carla releases her; now Victor can take her.
  const carla = await as(browser, "teamlead@lakesidefreight.test");
  await carla.getByRole("link", { name: "My team" }).click();
  const north = shown(carla).getByTestId("team-Team North");
  await north.getByRole("button", { name: "Release Priya Nair from the team" }).click();
  await expect(north.getByTestId("team-member")).toHaveCount(1);

  await victor.reload();
  await shown(victor).getByLabel(`Dispatcher to add to ${south}`).selectOption({ label: "Priya Nair" });
  await shown(victor).getByRole("button", { name: "Add", exact: true }).click();
  await expect(shown(victor).getByTestId(`team-${south}`).getByTestId("team-member")).toHaveText(["Priya NairRelease"]);

  // Back as seeded: the admin deletes the team (Priya is free again) and Carla takes her back.
  await admin.reload();
  admin.once("dialog", (d) => d.accept());
  await shown(admin).getByTestId(`team-${south}`).getByRole("button", { name: "Delete team" }).click();
  await expect(shown(admin).getByTestId(`team-${south}`)).toHaveCount(0);
  await carla.reload();
  await shown(carla).getByLabel("Dispatcher to add to Team North").selectOption({ label: "Priya Nair" });
  await shown(carla).getByRole("button", { name: "Add", exact: true }).click();
  await expect(shown(carla).getByTestId("team-Team North").getByTestId("team-member")).toHaveCount(2);
});

// Loads (0011d): seed load 1004 is on truck 105 (Priya), 1011 on 112 (open), 1010 on 111 (Luis).
test("a dispatcher sees only their own loads; the team leader hands one over", async ({ browser }) => {
  const luis = await as(browser, "dispatch@lakesidefreight.test");
  // These seed loads are delivered and older than the first page of Lazy loads.
  await luis.goto("/loads?view=lazy&shown=100");
  await expect(shown(luis).getByTestId("load-1010")).toContainText("Luis Ortega");
  await expect(shown(luis).getByTestId("load-1004")).toHaveCount(0);
  // 1011's driver has no dispatcher, so the load is open (0011e): everyone sees it.
  await expect(shown(luis).getByTestId("load-1011")).toContainText("Open");
  await expect(shown(luis).getByLabel("Filter by dispatcher")).toHaveCount(0);

  const carla = await as(browser, "teamlead@lakesidefreight.test");
  await carla.goto("/loads?view=lazy&shown=100&dispatcher=10000000-0000-4000-8000-000000000009");
  await expect(shown(carla).getByTestId("load-1004")).toContainText("Priya Nair");
  await expect(shown(carla).getByTestId("load-1010")).toHaveCount(0);
  await shown(carla).getByTestId("load-1004").getByRole("link", { name: "1004" }).click();
  await carla.waitForLoadState("networkidle");
  const form = shown(carla).getByRole("form", { name: "Load dispatcher" });
  await form.getByLabel("Dispatcher").selectOption({ label: "Luis Ortega" });
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form.getByText("Dispatcher saved.")).toBeVisible();
  await expect(shown(carla).getByTestId("load-event").last()).toContainText("Dispatcher: Priya Nair → Luis Ortega");

  await luis.reload();
  await expect(shown(luis).getByTestId("load-1004")).toContainText("Luis Ortega");

  // Back as seeded.
  await carla.reload();
  await shown(carla).getByRole("form", { name: "Load dispatcher" }).getByLabel("Dispatcher").selectOption({ label: "Priya Nair" });
  await shown(carla).getByRole("form", { name: "Load dispatcher" }).getByRole("button", { name: "Save" }).click();
  await expect(shown(carla).getByRole("form", { name: "Load dispatcher" }).getByText("Dispatcher saved.")).toBeVisible();
});

// Open loads (0011e): seed load 1066 has no dispatcher. Every dispatcher sees it on the board; the first to take it wins.
test("an open load is on the board for every dispatcher until one takes it", async ({ browser }) => {
  const luis = await as(browser, "dispatch@lakesidefreight.test");
  const priya = await as(browser, "dispatch2@lakesidefreight.test");
  for (const page of [luis, priya]) {
    await page.goto("/dispatch");
    await expect(shown(page).getByTestId("open-1066")).toBeVisible();
  }
  // Before taking it, a dispatcher can look but not change it.
  await priya.goto("/loads?dispatcher=none");
  await shown(priya).getByTestId("load-1066").getByRole("link", { name: "1066" }).click();
  await expect(shown(priya).getByTestId("load-dispatcher")).toHaveText("Open — not taken yet");
  await expect(shown(priya).getByRole("link", { name: "Edit load" })).toHaveCount(0);
  await priya.goto("/dispatch");
  await shown(priya).getByTestId("open-1066").getByRole("button", { name: "Take load" }).click();
  await expect(shown(priya).getByTestId("open-1066")).toHaveCount(0);
  await expect(shown(priya).getByTestId("unassigned-1066")).toBeVisible();

  await luis.reload();
  await expect(shown(luis).getByTestId("open-1066")).toHaveCount(0);
  await expect(shown(luis).getByTestId("unassigned-1066")).toHaveCount(0);

  // Back as seeded: the admin makes it open again.
  const admin = await as(browser, "admin@lakesidefreight.test");
  await admin.goto("/loads?dispatcher=10000000-0000-4000-8000-000000000009");
  await shown(admin).getByTestId("load-1066").getByRole("link", { name: "1066" }).click();
  await admin.waitForLoadState("networkidle");
  const form = shown(admin).getByRole("form", { name: "Load dispatcher" });
  await expect(shown(admin).getByTestId("load-event").last()).toContainText("Taken from open loads");
  await form.getByLabel("Dispatcher").selectOption({ label: "No dispatcher" });
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form.getByText("Dispatcher saved.")).toBeVisible();
});
