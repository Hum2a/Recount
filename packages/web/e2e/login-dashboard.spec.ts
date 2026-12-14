import { expect, test } from "@playwright/test";

test("login > dashboard against the mocked API", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();

  await page.getByRole("textbox", { name: "Email" }).fill("smoke@example.com");
  await page.locator("#login-password").fill("VeryStrong#2026");
  await page.getByRole("button", { name: "Sign in" }).click();

  await page.waitForURL("**/dashboard");
  await expect(page.getByText("smoke@example.com")).toBeVisible();
  await expect(page.getByRole("heading", { name: /Today \(/ })).toBeVisible();
  await expect(page.locator("li", { hasText: "Ship the smoke test" })).toBeVisible();
  await expect(page.getByText("example.com", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Generate today's report/ })).toBeVisible();
});

test("dashboard redirects signed-out visitors to login", async ({ page }) => {
  await page.goto("/dashboard");
  await page.waitForURL("**/login**");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});
