import { expect, type Page, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { PDFDict, PDFDocument, PDFName } from "pdf-lib";
import { DEMO_PASSWORD } from "../../local-backend/src/demo-users.ts";

test.describe.configure({ mode: "serial" });

async function signIn(page: Page, name: string) {
  await page.goto("/login");
  await signInHere(page, name);
}

async function signInHere(page: Page, name: string) {
  await page.getByLabel("Email").fill(`${name}@demo.test`);
  await page.getByLabel("Password").fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByLabel("Account menu")).toBeVisible();
}

const problems: string[] = [];
test.beforeEach(({ page }) => {
  problems.length = 0;
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") problems.push(m.text()); });
});
test.afterEach(() => expect(problems).toEqual([]));

let qr = "";
let code = "";

test("a student applies", async ({ page }) => {
  await signIn(page, "student");
  await page.getByRole("link", { name: "Open profile" }).click();
  // A tall picture, red at the very top: filling the frame cuts the red off, the whole photo keeps it.
  const tall = await page.evaluate(() => {
    const c = Object.assign(document.createElement("canvas"), { width: 200, height: 400 }), g = c.getContext("2d")!;
    g.fillStyle = "navy"; g.fillRect(0, 0, 200, 400); g.fillStyle = "red"; g.fillRect(0, 0, 200, 60);
    return c.toDataURL("image/png").split(",")[1];
  });
  await page.getByLabel("Photo file").setInputFiles({ name: "me.png", mimeType: "image/png", buffer: Buffer.from(tall, "base64") });
  const topIsRed = (target: string) => page.locator(target).evaluate((el) => {
    const c = Object.assign(document.createElement("canvas"), { width: 100, height: 100 }), g = c.getContext("2d")!;
    g.drawImage(el as HTMLCanvasElement | HTMLImageElement, 0, 0, 100, 100);
    const [red, green] = g.getImageData(50, 5, 1, 1).data;
    return red > 200 && green < 60;
  });
  const frame = page.getByRole("group", { name: "Photo position" });
  await expect(frame).toBeVisible();
  expect(await topIsRed("[role=dialog] canvas")).toBe(false);
  const box = (await frame.boundingBox())!;
  await page.mouse.move(box.x + 100, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + 100, box.y + 260, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => topIsRed("[role=dialog] canvas")).toBe(true);
  await page.getByRole("button", { name: "Fill frame" }).click();
  await expect.poll(() => topIsRed("[role=dialog] canvas")).toBe(false);
  await page.getByRole("button", { name: "Whole photo" }).click();
  await page.screenshot({ path: "test-results/shots/photo-fit.png" });
  await page.getByRole("button", { name: "Save photo" }).click();
  await expect(page.getByText("Profile saved")).toBeVisible();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect.poll(() => topIsRed('img[alt="Your photo"]')).toBe(true);
  await page.getByRole("button", { name: "Adjust" }).click();
  await page.getByLabel("Zoom").press("ArrowRight");
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.goto("/apply");
  await page.getByLabel("Route").selectOption({ label: "North Campus Loop" });
  await page.getByText("North Hostel", { exact: true }).click();
  await page.getByText("3 months").click();
  await page.screenshot({ path: "test-results/shots/apply.png" });
  await page.getByRole("button", { name: "Send application" }).click();
  await expect(page.getByText("Your department is reviewing it.")).toBeVisible();
});

test("faculty approve it", async ({ page }) => {
  await signIn(page, "faculty");
  await expect(page.getByText("Asha Rao")).toBeVisible();
  await page.screenshot({ path: "test-results/shots/faculty.png" });
  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("No applications here.")).toBeVisible();
});

test("the student cancels, fails, then pays, and downloads the pass", async ({ page }) => {
  await signIn(page, "student");
  await page.getByRole("link", { name: /^Pay/ }).first().click();
  // Run with VITE_PAYMENTS=razorpay to take the Razorpay path instead of the dummy checkout.
  const razorpay = process.env.VITE_PAYMENTS === "razorpay";
  const open = page.getByRole("button", { name: razorpay ? "Pay with Razorpay" : "Pay now" });
  await open.click();
  await page.getByRole("button", { name: razorpay ? "Cancel" : "Close" }).click();
  await expect(page.getByText("Payment not completed")).toBeVisible();
  await open.click();
  if (!razorpay) {
    await page.getByRole("button", { name: "Netbanking" }).click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: "test-results/shots/checkout.png" });
  }
  await page.getByRole("button", { name: "Simulate a failed payment" }).click();
  if (!razorpay) {
    await expect(page.getByText("Payment failed")).toBeVisible();
    await page.getByRole("button", { name: "Try again" }).click();
  }
  await page.getByRole("button", { name: razorpay ? "Pay" : /^Pay ₹/, exact: razorpay }).click();
  if (!razorpay) {
    await expect(page.getByText("Payment successful")).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: "test-results/shots/checkout-done.png" });
  }
  await expect(page).toHaveURL(/my-pass/);
  const image = page.getByAltText("Pass QR code");
  await expect(image).toBeVisible();
  qr = (await image.getAttribute("src"))!;
  code = (await page.getByText(/^[0-9A-F]{4}-[0-9A-F]{4}$/).textContent())!;
  await page.screenshot({ path: "test-results/shots/pass.png", fullPage: true });
  await image.click();
  await expect(page.getByAltText("Enlarged pass QR code")).toBeVisible();
  await page.keyboard.press("Escape");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF" }).click();
  const file = await download;
  await file.saveAs("test-results/shots/bus-pass.pdf");
  expect(readFileSync("test-results/shots/bus-pass.pdf").subarray(0, 5).toString()).toBe("%PDF-");
  // A Marathi name cannot use the PDF's own fonts, so it goes in as a picture beside the photo and QR code.
  const rename = async (first: string, last: string) => {
    await page.goto("/profile");
    await page.getByLabel("First name").fill(first);
    await page.getByLabel("Last name").fill(last);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Profile saved")).toBeVisible();
  };
  const pictures = async (path: string) => (await PDFDocument.load(readFileSync(path))).getPage(0).node.Resources()!.lookup(PDFName.of("XObject"), PDFDict).keys().length;
  await rename("ज्ञानेश्वरी", "क्षीरसागर");
  await page.goto("/my-pass");
  const marathi = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF" }).click();
  await (await marathi).saveAs("test-results/shots/bus-pass-marathi.pdf");
  expect(await pictures("test-results/shots/bus-pass-marathi.pdf")).toBe(await pictures("test-results/shots/bus-pass.pdf") + 1);
  await rename("Asha", "Rao");
  await page.goto("/apply");
  await expect(page.getByText("renew it in its last 15 days")).toBeVisible();
  await page.goto("/admin/users"); // not theirs, so they land at home
  await expect(page).toHaveURL(/dashboard/);
});

test("a conductor scans the QR code, then types the short code", async ({ page }) => {
  await signIn(page, "conductor");
  await page.getByLabel("QR picture").setInputFiles({ name: "qr.png", mimeType: "image/png", buffer: Buffer.from(qr.split(",")[1], "base64") });
  await expect(page.getByText("Valid pass")).toBeVisible();
  await expect(page.getByText("Asha Rao")).toBeVisible();
  await page.screenshot({ path: "test-results/shots/scan.png" });
  await page.getByRole("button", { name: "Check next pass" }).click();
  await page.getByLabel("Or type the pass code").fill(code);
  await page.getByRole("button", { name: "Check" }).click();
  await expect(page.getByText("Valid pass")).toBeVisible();
});

test("an administrator manages routes, fees, users and reports", async ({ page }) => {
  await signIn(page, "admin");
  await expect(page.getByText("1 of 40")).toBeVisible();
  await page.screenshot({ path: "test-results/shots/admin.png" });

  await page.goto("/admin/routes");
  await page.getByRole("button", { name: "Add route" }).click();
  for (const [label, value] of [["Name", "Lake Road"], ["Code", "lkr"], ["From", "Lake"], ["To", "College"]]) await page.getByLabel(label, { exact: true }).fill(value);
  await page.getByRole("button", { name: "Save route" }).click();
  const row = page.getByRole("row", { name: /Lake Road/ });
  await row.getByRole("button", { name: "Stops & buses" }).click();
  await page.getByLabel("New stop").fill("Lake Gate");
  await page.getByRole("button", { name: "Add stop" }).click();
  await expect(page.getByRole("button", { name: "Delete Lake Gate" })).toBeVisible();
  await page.screenshot({ path: "test-results/shots/routes.png" });
  await page.keyboard.press("Escape");

  await page.goto("/admin/fees");
  await page.getByRole("button", { name: "Add fee" }).click();
  await page.getByLabel("Route").selectOption({ label: "Lake Road" });
  await page.getByLabel("Months").fill("2");
  await page.getByLabel("Amount in rupees").fill("250.50");
  await page.getByRole("button", { name: "Save fee" }).click();
  await expect(page.getByText("₹250.50")).toBeVisible();

  await page.goto("/admin/users");
  await page.getByLabel("Search users").fill("imran");
  await expect(page.getByRole("row")).toHaveCount(2);
  await page.getByLabel("Role of Imran Shaikh").selectOption("conductor");
  await page.getByRole("button", { name: "Change role" }).click();
  await expect(page.getByLabel("Role of Imran Shaikh")).toHaveValue("conductor");

  await page.goto("/admin/payments");
  await expect(page.getByText("Asha Rao")).toBeVisible();
  await page.goto("/admin/reports");
  await expect(page.getByText("₹400.00").first()).toBeVisible();
  await page.screenshot({ path: "test-results/shots/reports.png" });
  const csv = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export payments" }).click();
  await csv;
  await page.getByRole("button", { name: "Create PDF" }).click();
  const save = page.getByRole("button", { name: "Download PDF" });
  await expect(save).toBeEnabled();
  const report = page.waitForEvent("download", (d) => d.suggestedFilename().startsWith("bus-pass-report-"));
  await save.click();
  await (await report).saveAs("test-results/shots/report.pdf");
  expect(readFileSync("test-results/shots/report.pdf").subarray(0, 5).toString()).toBe("%PDF-");
  await page.screenshot({ path: "test-results/shots/report-builder.png" });
  for (const box of await page.getByRole("checkbox").all()) await box.uncheck();
  await expect(save).toBeDisabled();
  await page.goto("/admin/audit");
  await expect(page.getByRole("row", { name: /Nisha Kulkarni.*role: student → conductor/ })).toBeVisible();
  await page.screenshot({ path: "test-results/shots/audit.png" });
  await page.goto("/admin/settings");
  await expect(page.getByText("Mechanical")).toBeVisible();

  await page.goto("/faculty/verify");
  await page.getByRole("button", { name: "Revoke" }).click();
  await page.getByLabel("Reason, shown to the student").fill("Left the college");
  await page.getByRole("button", { name: "Revoke pass" }).click();
  await expect(page.getByText("No passes here.")).toBeVisible();
});

test("a new student registers and works on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 750 });
  await page.goto("/register");
  for (const [label, value] of [["First name", "Ravi"], ["Last name", "Nair"], ["Roll number", "ME-1"], ["Email", "ravi@demo.test"], ["Password", DEMO_PASSWORD]]) await page.getByLabel(label).fill(value);
  await page.getByLabel("Department").selectOption({ label: "Mechanical" });
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Hello, Ravi" })).toBeVisible();
  await page.screenshot({ path: "test-results/shots/phone.png" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.goto("/payments");
  await page.getByLabel("Account menu").click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/login/);
  await signInHere(page, "admin"); // the next person starts at their own home page
  await expect(page).toHaveURL(/admin\/dashboard/);
});
