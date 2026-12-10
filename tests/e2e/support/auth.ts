import { expect, type Page, test } from "@playwright/test";
import { SEED_TOTP_SECRET, totp } from "./totp";

export const SEED_PASSWORD = "Password123!";

/** Enter the authenticator code on the two-step page (0016a); retries once with the next code. */
export async function enterMfaCode(page: Page, secret = SEED_TOTP_SECRET) {
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.getByLabel("6-digit code").fill(totp(secret));
    await page.getByRole("button", { name: /Continue|Turn on two-step sign-in/ }).click();
    const passed = await page.waitForURL((url) => !url.pathname.startsWith("/mfa"), { timeout: 5_000 }).then(() => true, () => false);
    if (passed) return;
    // A code can be refused if it was just used (another test, same 30 seconds): wait for the next one. The wait can
    // be as long as a whole test may take, so the test gets that time on top (it timed out on CI, 12/10/2026).
    const wait = 30_000 - (Date.now() % 30_000) + 500;
    test.info().setTimeout(test.info().timeout + wait);
    await page.waitForTimeout(wait);
  }
  throw new Error("The authenticator code was refused three times");
}

/**
 * Sign in as a seeded user (supabase/seed.sql); owners and admins also enter the authenticator code.
 * Supabase ends a user's other password-only sessions when one of them passes the code, so a parallel test signing in
 * as the same owner or admin can be sent back to sign-in: then sign in again.
 */
export async function signInAs(page: Page, email: string, password = SEED_PASSWORD) {
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.goto("/sign-in");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/(dashboard|mfa\?)/);
    if (new URL(page.url()).pathname === "/mfa") await enterMfaCode(page);
    await page.waitForURL((url) => url.pathname === "/dashboard" || url.pathname === "/sign-in");
    if (new URL(page.url()).pathname === "/dashboard") return;
  }
  await expect(page).toHaveURL(/\/dashboard$/);
}
