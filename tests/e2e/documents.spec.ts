import { expect, test } from "@playwright/test";
import { signInAs } from "./support/auth";

const pdf = (text: string) => ({
  name: "Registration 2026.pdf",
  mimeType: "application/pdf",
  buffer: Buffer.from(`%PDF-1.4\n1 0 obj<<>>endobj\n% ${text}\ntrailer<<>>\n%%EOF\n`),
});

test("maintenance uploads a truck registration, opens it, and wrong files are refused", async ({ page }) => {
  await signInAs(page, "shop@lakesidefreight.test");
  await page.goto("/trucks");
  await page.getByRole("link", { name: "101", exact: true }).first().click();
  await page.getByRole("link", { name: "Documents" }).click();
  await expect(page.getByRole("button", { name: "Upload document" })).toBeVisible();

  // A Word file is refused before upload
  await page.getByLabel("File (PDF, JPG or PNG, up to 20 MB)").setInputFiles({
    name: "notes.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", buffer: Buffer.from("x"),
  });
  await page.getByLabel("Document type").selectOption("registration");
  await page.getByRole("button", { name: "Upload document" }).click();
  await expect(page.getByText("Only PDF, JPG and PNG files can be uploaded.")).toBeVisible();

  await page.getByLabel("File (PDF, JPG or PNG, up to 20 MB)").setInputFiles(pdf("truck 101"));
  await page.getByLabel("Document type").selectOption("registration");
  await page.getByLabel("Expires (optional)").fill("2027-03-31");
  await page.getByRole("button", { name: "Upload document" }).click();
  const doc = page.getByTestId("document-registration").first();
  await expect(doc).toContainText("Registration");
  await expect(doc).toContainText("Registration 2026.pdf");
  await expect(doc).toContainText("expires 03/31/2027");

  // Open goes through a short-lived signed link (the browser may show or download the PDF, so check the link itself).
  const signed = page.context().waitForEvent("request", (r) => /\/storage\/v1\/object\/sign\/documents\//.test(r.url()));
  await doc.getByRole("button", { name: /^Open/ }).click();
  const url = (await signed).url();
  const file = await page.request.get(url);
  expect(file.status()).toBe(200);
  expect(file.headers()["content-type"]).toBe("application/pdf");
  // maintenance can't remove documents
  await expect(doc.getByRole("button", { name: /^Remove/ })).toHaveCount(0);
});

test("driver documents: admin uploads and removes them", async ({ page }) => {
  await signInAs(page, "admin@lakesidefreight.test");
  await page.goto("/drivers");
  await page.getByTestId("driver-Carter-James").getByRole("link", { name: "James Carter" }).click();
  // The general upload at the bottom (each qualification-file row has its own too).
  const upload = page.getByRole("form", { name: "Upload a document" });
  await upload.getByLabel("File (PDF, JPG or PNG, up to 20 MB)").setInputFiles({ ...pdf("cdl"), name: "CDL Carter.pdf" });
  await upload.getByLabel("Document type").selectOption("cdl");
  await upload.getByRole("button", { name: "Upload document" }).click();
  const doc = page.getByTestId("document-cdl");
  await expect(doc).toContainText("CDL Carter.pdf");

  page.once("dialog", (d) => d.accept());
  await doc.getByRole("button", { name: /^Remove/ }).click();
  await expect(page.getByTestId("document-cdl")).toHaveCount(0);
});

test("viewers see truck documents but can't upload", async ({ page }) => {
  await signInAs(page, "viewer@lakesidefreight.test");
  await page.goto("/trucks");
  await page.getByRole("link", { name: "102", exact: true }).first().click();
  await page.getByRole("link", { name: "Documents" }).click();
  await expect(page.getByText("No documents yet.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Upload document" })).toHaveCount(0);
});

// Qualification file (0013a, decision of 12/03/2026): each required driver document with its status and Upload.
test("the driver qualification file lists what's missing and uploads straight into a row", async ({ page }) => {
  const last = `Dq${Date.now().toString().slice(-6)}`;
  await signInAs(page, "admin@lakesidefreight.test");
  await page.goto("/drivers/new");
  await page.getByLabel("First name").fill("Nora");
  await page.getByLabel("Last name").fill(last);
  await page.getByRole("button", { name: "Add driver" }).click();
  await expect(page.getByRole("heading", { name: new RegExp(`Nora ${last}`) })).toBeVisible();
  await page.waitForLoadState("networkidle");
  // A new driver has nothing on file.
  await expect(page.getByTestId("dq-count")).toHaveText("0 of 9 on file");
  const psp = page.getByTestId("dq-psp");
  await expect(psp).toContainText("Missing");

  await psp.getByText("Upload", { exact: true }).click();
  const form = psp.getByRole("form", { name: "Upload PSP report" });
  await expect(form.getByLabel("Document type")).toHaveCount(0); // the row decides the type
  await form.getByLabel("File (PDF, JPG or PNG, up to 20 MB)").setInputFiles({ ...pdf("psp"), name: "PSP report.pdf" });
  await form.getByRole("button", { name: "Upload document" }).click();

  await expect(page.getByTestId("dq-psp")).toContainText("On file · PSP report.pdf");
  await expect(page.getByTestId("dq-psp")).not.toContainText("Missing");
  await expect(page.getByTestId("dq-count")).toHaveText("1 of 9 on file");
  // It's also in the driver's documents list.
  await expect(page.getByTestId("document-psp")).toContainText("PSP report.pdf");
});
