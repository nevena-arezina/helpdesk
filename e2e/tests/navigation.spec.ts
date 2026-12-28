import { test, expect } from "@playwright/test";
import { loginAsAdmin } from "../fixtures/auth";

test.describe("Navbar navigation", () => {
  test("clicking the app name in the navbar returns to the dashboard from /users", async ({ page }) => {
    await loginAsAdmin(page);
    await page.getByRole("link", { name: "Users" }).click();
    await expect(page).toHaveURL("/users");

    await page.getByRole("link", { name: "Helpdesk" }).click();
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  });
});
