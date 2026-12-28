import { test, expect } from "@playwright/test";
import { ADMIN, AGENT, login, loginAsAdmin } from "../fixtures/auth";
import { createUserViaApi, trySignIn, uniqueUser } from "../fixtures/users";

// Happy paths for user CRUD through the real UI, server and database.
// Form validation, dialogs and error messages are covered by component tests.

test.describe("User Management", () => {
  test("lists users", async ({ page }) => {
    await loginAsAdmin(page);
    await page.getByRole("link", { name: "Users" }).click();
    await expect(page).toHaveURL("/users");

    await expect(page.getByRole("row", { name: new RegExp(ADMIN.email) })).toContainText("admin");
    await expect(page.getByRole("row", { name: new RegExp(AGENT.email) })).toContainText("agent");
  });

  test("creates a user who can then sign in", async ({ page }) => {
    const user = uniqueUser("created");
    await loginAsAdmin(page);
    await page.goto("/users");

    await page.getByRole("button", { name: "New User" }).click();
    const dialog = page.getByRole("dialog", { name: "Create User" });
    await dialog.getByLabel("Name").fill(user.name);
    await dialog.getByLabel("Email").fill(user.email);
    await dialog.getByLabel("Password").fill(user.password);
    await dialog.getByRole("button", { name: "Create User" }).click();
    await expect(dialog).toBeHidden();

    await page.reload();
    await expect(page.getByRole("row", { name: new RegExp(user.email) })).toContainText("agent");

    await page.context().clearCookies();
    await login(page, user);
    await expect(page).toHaveURL("/");
  });

  test("edits a user's name, email and password", async ({ page }) => {
    const user = uniqueUser("edit");
    const updated = { ...uniqueUser("edited"), password: "changedpassword456" };
    await loginAsAdmin(page);
    await createUserViaApi(page, user);
    await page.goto("/users");

    await page.getByRole("button", { name: `Edit ${user.name}` }).click();
    const dialog = page.getByRole("dialog", { name: "Edit User" });
    await dialog.getByLabel("Name").fill(updated.name);
    await dialog.getByLabel("Email").fill(updated.email);
    await dialog.getByLabel("Password").fill(updated.password);
    await dialog.getByRole("button", { name: "Save Changes" }).click();
    await expect(dialog).toBeHidden();

    await page.reload();
    await expect(page.getByRole("row", { name: new RegExp(updated.email) })).toContainText(updated.name);
    await expect(page.getByRole("row", { name: new RegExp(user.email) })).toHaveCount(0);

    expect(await trySignIn(page, updated)).toBe(true);
  });

  test("deletes a user, who can then no longer sign in", async ({ page }) => {
    const user = uniqueUser("deleted");
    await loginAsAdmin(page);
    await createUserViaApi(page, user);
    await page.goto("/users");

    await page.getByRole("button", { name: `Delete ${user.name}`, exact: true }).click();
    const dialog = page.getByRole("alertdialog", { name: "Delete User" });
    await dialog.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(dialog).toBeHidden();

    await page.reload();
    await expect(page.getByRole("row", { name: new RegExp(ADMIN.email) })).toBeVisible();
    await expect(page.getByRole("row", { name: new RegExp(user.email) })).toHaveCount(0);

    expect(await trySignIn(page, user)).toBe(false);
  });
});
