import { test, expect, type Page } from "@playwright/test";
import { ADMIN, AGENT, login, loginAsAdmin, loginAsAgent } from "../fixtures/auth";

// Redirects for /users (signed out, agent) are already covered in auth.spec.ts.
// These tests cover the full-stack data flow: DB -> GET /api/users -> table.

test.describe("Users page (admin)", () => {
  test("lists the seeded users with their roles after navigating via the nav link", async ({ page }) => {
    await loginAsAdmin(page);
    await page.getByRole("link", { name: "Users" }).click();
    await expect(page).toHaveURL("/users");
    await expect(page.getByRole("heading", { name: "Users" })).toBeVisible();

    const adminRow = page.getByRole("row", { name: new RegExp(ADMIN.email) });
    await expect(adminRow).toContainText(ADMIN.name);
    await expect(adminRow).toContainText("admin");

    const agentRow = page.getByRole("row", { name: new RegExp(AGENT.email) });
    await expect(agentRow).toContainText(AGENT.name);
    await expect(agentRow).toContainText("agent");
  });

  test("still lists users after a reload", async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto("/users");
    await page.reload();
    await expect(page).toHaveURL("/users");
    await expect(page.getByRole("cell", { name: ADMIN.email })).toBeVisible();
    await expect(page.getByRole("cell", { name: AGENT.email })).toBeVisible();
  });
});

test.describe("GET /api/users authorization", () => {
  test("returns 401 without a session", async ({ request }) => {
    expect((await request.get("/api/users")).status()).toBe(401);
  });

  test("returns 403 for an agent and does not leak user data", async ({ page }) => {
    await loginAsAgent(page);
    const res = await page.request.get("/api/users");
    expect(res.status()).toBe(403);
    expect(await res.text()).not.toContain(ADMIN.email);
  });

  test("returns users for an admin without sensitive fields", async ({ page }) => {
    await loginAsAdmin(page);
    const res = await page.request.get("/api/users");
    expect(res.status()).toBe(200);
    const { users } = await res.json();
    expect(users.map((u: { email: string }) => u.email)).toEqual(
      expect.arrayContaining([ADMIN.email, AGENT.email]),
    );
    for (const user of users) {
      expect(Object.keys(user).sort()).toEqual(["createdAt", "email", "id", "name", "role"]);
    }
  });
});

// Unique per call so parallel tests/workers never collide in the shared test DB.
function uniqueUser(prefix: string) {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return { name: `${prefix} ${suffix}`, email: `${prefix}-${suffix}@example.com`, password: "newpassword123" };
}

test.describe("Create user (admin)", () => {
  test("creates a user via the dialog; it persists after reload and can sign in", async ({ page }) => {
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
    const row = page.getByRole("row", { name: new RegExp(user.email) });
    await expect(row).toContainText(user.name);
    await expect(row).toContainText("agent");

    await page.reload();
    await expect(page.getByRole("row", { name: new RegExp(user.email) })).toContainText("agent");

    // Sign out by dropping the admin session, then log in as the new user.
    await page.context().clearCookies();
    await login(page, user);
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  });

  test("shows the server error when the email already exists (case-insensitive)", async ({ page }) => {
    const user = uniqueUser("dupe");
    await loginAsAdmin(page);
    await page.goto("/users");

    await page.getByRole("button", { name: "New User" }).click();
    const dialog = page.getByRole("dialog", { name: "Create User" });
    await dialog.getByLabel("Name").fill(user.name);
    await dialog.getByLabel("Email").fill(ADMIN.email.toUpperCase());
    await dialog.getByLabel("Password").fill(user.password);
    await dialog.getByRole("button", { name: "Create User" }).click();

    await expect(dialog.getByText("Email already exists")).toBeVisible();
    await expect(dialog).toBeVisible();
  });
});

test.describe("POST /api/users authorization and validation", () => {
  test("returns 401 without a session", async ({ request }) => {
    const user = uniqueUser("anon");
    const res = await request.post("/api/users", { data: user });
    expect(res.status()).toBe(401);
  });

  test("returns 403 for an agent and does not create the user", async ({ page }) => {
    const user = uniqueUser("forbidden");
    await loginAsAgent(page);
    const res = await page.request.post("/api/users", { data: user });
    expect(res.status()).toBe(403);

    // Verify as admin that nothing was created.
    await page.context().clearCookies();
    await login(page, ADMIN);
    await expect(page).toHaveURL("/");
    const list = await page.request.get("/api/users");
    const { users } = await list.json();
    expect(users.map((u: { email: string }) => u.email)).not.toContain(user.email);
  });

  test("returns 400 for an invalid body and 409 for a duplicate email", async ({ page }) => {
    await loginAsAdmin(page);
    const invalid = await page.request.post("/api/users", {
      data: { name: "ab", email: "not-an-email", password: "short" },
    });
    expect(invalid.status()).toBe(400);

    const dupe = await page.request.post("/api/users", {
      data: { ...uniqueUser("dupe-api"), email: AGENT.email },
    });
    expect(dupe.status()).toBe(409);
    expect((await dupe.json()).error).toBe("Email already exists");
  });
});

// ---- Edit user ----

type TestUser = ReturnType<typeof uniqueUser>;

// Creates the user to edit through the API as the (already logged in) admin,
// so tests never touch the seeded ADMIN/AGENT users.
async function createUserViaApi(page: Page, user: TestUser) {
  const res = await page.request.post("/api/users", { data: user });
  expect(res.status()).toBe(201);
  return (await res.json()).user as { id: string; name: string; email: string; role: string };
}

async function openEditDialog(page: Page, name: string) {
  await page.goto("/users");
  await page.getByRole("button", { name: `Edit ${name}` }).click();
  const dialog = page.getByRole("dialog", { name: "Edit User" });
  await expect(dialog).toBeVisible();
  return dialog;
}

// Signs out by dropping the session, then attempts a sign-in and returns whether the API accepted it.
async function trySignIn(page: Page, creds: { email: string; password: string }) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Email").fill(creds.email);
  await page.getByLabel("Password").fill(creds.password);
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.url().includes("/api/auth/sign-in/email")),
    page.getByRole("button", { name: "Sign in" }).click(),
  ]);
  return response.ok();
}

test.describe("Edit user (admin)", () => {
  test("edits name and email via the dialog; role is unchanged and it persists after reload", async ({ page }) => {
    const user = uniqueUser("edit");
    const updated = uniqueUser("edited");
    await loginAsAdmin(page);
    const created = await createUserViaApi(page, user);

    const dialog = await openEditDialog(page, user.name);
    await dialog.getByLabel("Name").fill(updated.name);
    await dialog.getByLabel("Email").fill(updated.email);
    await dialog.getByRole("button", { name: "Save Changes" }).click();

    await expect(dialog).toBeHidden();
    const row = page.getByRole("row", { name: new RegExp(updated.email) });
    await expect(row).toContainText(updated.name);
    await expect(row).toContainText(created.role);
    await expect(page.getByRole("cell", { name: user.email })).toHaveCount(0);

    await page.reload();
    const reloadedRow = page.getByRole("row", { name: new RegExp(updated.email) });
    await expect(reloadedRow).toContainText(updated.name);
    await expect(reloadedRow).toContainText("agent");
  });

  test("blank password keeps the old password working", async ({ page }) => {
    const user = uniqueUser("keeppw");
    const updated = uniqueUser("keeppw-new");
    await loginAsAdmin(page);
    await createUserViaApi(page, user);

    const dialog = await openEditDialog(page, user.name);
    await dialog.getByLabel("Name").fill(updated.name);
    await dialog.getByLabel("Email").fill(updated.email);
    await dialog.getByRole("button", { name: "Save Changes" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("row", { name: new RegExp(updated.email) })).toBeVisible();

    expect(await trySignIn(page, { email: updated.email, password: user.password })).toBe(true);
    await expect(page).toHaveURL("/");
  });

  test("a new password works for sign-in and the old one no longer does", async ({ page }) => {
    const user = uniqueUser("newpw");
    const newPassword = "brandnewpassword456";
    await loginAsAdmin(page);
    await createUserViaApi(page, user);

    const dialog = await openEditDialog(page, user.name);
    await dialog.getByLabel("Password").fill(newPassword);
    await dialog.getByRole("button", { name: "Save Changes" }).click();
    await expect(dialog).toBeHidden();

    expect(await trySignIn(page, { email: user.email, password: user.password })).toBe(false);
    await expect(page).toHaveURL(/\/login/);

    expect(await trySignIn(page, { email: user.email, password: newPassword })).toBe(true);
    await expect(page).toHaveURL("/");
  });

  test("shows 'Email already exists' when using another user's email and changes nothing", async ({ page }) => {
    const user = uniqueUser("clash");
    await loginAsAdmin(page);
    await createUserViaApi(page, user);

    const dialog = await openEditDialog(page, user.name);
    await dialog.getByLabel("Name").fill("Should Not Persist");
    await dialog.getByLabel("Email").fill(AGENT.email);
    await dialog.getByRole("button", { name: "Save Changes" }).click();

    await expect(dialog.getByText("Email already exists")).toBeVisible();
    await expect(dialog).toBeVisible();

    await page.reload();
    const row = page.getByRole("row", { name: new RegExp(user.email) });
    await expect(row).toContainText(user.name);
    await expect(page.getByText("Should Not Persist")).toHaveCount(0);
    // The seeded agent keeps its own name.
    await expect(page.getByRole("row", { name: new RegExp(AGENT.email) })).toContainText(AGENT.name);
  });
});

test.describe("PUT /api/users/:id authorization and validation", () => {
  test("returns 401 without a session", async ({ request }) => {
    const res = await request.put("/api/users/1", { data: { ...uniqueUser("anon-put"), password: "" } });
    expect(res.status()).toBe(401);
  });

  test("returns 403 for an agent and leaves the user unchanged", async ({ page }) => {
    const user = uniqueUser("put-forbidden");
    await loginAsAdmin(page);
    const created = await createUserViaApi(page, user);

    await page.context().clearCookies();
    await loginAsAgent(page);
    const res = await page.request.put(`/api/users/${created.id}`, {
      data: { name: "Hacked Name", email: user.email, password: "" },
    });
    expect(res.status()).toBe(403);

    await page.context().clearCookies();
    await loginAsAdmin(page);
    const { users } = await (await page.request.get("/api/users")).json();
    const found = users.find((u: { id: string }) => u.id === created.id);
    expect(found.name).toBe(user.name);
  });

  test("returns 400 for an invalid body, 404 for an unknown id and 409 for a duplicate email", async ({ page }) => {
    const user = uniqueUser("put-validate");
    await loginAsAdmin(page);
    const created = await createUserViaApi(page, user);

    const invalid = await page.request.put(`/api/users/${created.id}`, {
      data: { name: "ab", email: "not-an-email", password: "short" },
    });
    expect(invalid.status()).toBe(400);

    const missing = await page.request.put("/api/users/999999999", {
      data: { name: user.name, email: uniqueUser("ghost").email, password: "" },
    });
    expect(missing.status()).toBe(404);
    expect((await missing.json()).error).toBe("User not found");

    const dupe = await page.request.put(`/api/users/${created.id}`, {
      data: { name: user.name, email: AGENT.email.toUpperCase(), password: "" },
    });
    expect(dupe.status()).toBe(409);
    expect((await dupe.json()).error).toBe("Email already exists");

    // Keeping your own email is allowed.
    const same = await page.request.put(`/api/users/${created.id}`, {
      data: { name: `${user.name} v2`, email: user.email, password: "" },
    });
    expect(same.status()).toBe(200);
    expect((await same.json()).user.role).toBe("agent");
  });
});

// ---- Delete user (soft delete) ----

async function confirmDelete(page: Page, name: string) {
  await page.goto("/users");
  await page.getByRole("button", { name: `Delete ${name}`, exact: true }).click();
  const dialog = page.getByRole("alertdialog", { name: "Delete User" });
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe("Delete user (admin)", () => {
  test("deletes a user via the confirm dialog; the row stays gone after reload", async ({ page }) => {
    const user = uniqueUser("del");
    await loginAsAdmin(page);
    await createUserViaApi(page, user);

    const dialog = await confirmDelete(page, user.name);
    await dialog.getByRole("button", { name: "Delete", exact: true }).click();

    await expect(dialog).toBeHidden();
    await expect(page.getByRole("row", { name: new RegExp(user.email) })).toHaveCount(0);

    await page.reload();
    await expect(page.getByRole("cell", { name: ADMIN.email })).toBeVisible();
    await expect(page.getByRole("row", { name: new RegExp(user.email) })).toHaveCount(0);
  });

  test("cancelling leaves the user in place after reload", async ({ page }) => {
    const user = uniqueUser("keep");
    await loginAsAdmin(page);
    await createUserViaApi(page, user);

    const dialog = await confirmDelete(page, user.name);
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();

    await page.reload();
    await expect(page.getByRole("row", { name: new RegExp(user.email) })).toBeVisible();
  });

  test("a deleted user cannot sign in", async ({ page }) => {
    const user = uniqueUser("nologin");
    await loginAsAdmin(page);
    await createUserViaApi(page, user);

    const dialog = await confirmDelete(page, user.name);
    await dialog.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(dialog).toBeHidden();

    expect(await trySignIn(page, user)).toBe(false);
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByText("Invalid email or password")).toBeVisible();
  });

  test("a signed-in user loses access once an admin deletes them", async ({ page, browser }) => {
    const user = uniqueUser("kicked");
    await loginAsAdmin(page);
    const created = await createUserViaApi(page, user);

    // The victim signs in within a separate browser context.
    const victimContext = await browser.newContext();
    try {
      const victim = await victimContext.newPage();
      await login(victim, user);
      await expect(victim).toHaveURL("/");
      expect((await victim.request.get("/api/me")).status()).toBe(200);

      const res = await page.request.delete(`/api/users/${created.id}`);
      expect(res.status()).toBe(204);

      expect((await victim.request.get("/api/me")).status()).toBe(401);
      await victim.goto("/");
      await expect(victim).toHaveURL(/\/login/);
    } finally {
      await victimContext.close();
    }
  });

  test("the seeded admin has no delete button and cannot be deleted via the API", async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto("/users");
    await expect(page.getByRole("button", { name: `Delete ${ADMIN.name}`, exact: true })).toHaveCount(0);

    const { users } = await (await page.request.get("/api/users")).json();
    const admin = users.find((u: { email: string }) => u.email === ADMIN.email);

    const res = await page.request.delete(`/api/users/${admin.id}`);
    expect(res.status()).toBe(403);
    expect((await res.json()).error).toBe("Admin users cannot be deleted");

    await page.reload();
    await expect(page.getByRole("cell", { name: ADMIN.email })).toBeVisible();
    expect(await trySignIn(page, ADMIN)).toBe(true);
    await expect(page).toHaveURL("/");
  });
});

test.describe("DELETE /api/users/:id", () => {
  test("returns 401 without a session", async ({ request }) => {
    expect((await request.delete("/api/users/1")).status()).toBe(401);
  });

  test("returns 403 for an agent and does not delete the target", async ({ page }) => {
    const user = uniqueUser("del-forbidden");
    await loginAsAdmin(page);
    const created = await createUserViaApi(page, user);

    await page.context().clearCookies();
    await loginAsAgent(page);
    expect((await page.request.delete(`/api/users/${created.id}`)).status()).toBe(403);

    await page.context().clearCookies();
    await loginAsAdmin(page);
    const { users } = await (await page.request.get("/api/users")).json();
    expect(users.map((u: { email: string }) => u.email)).toContain(user.email);
  });

  test("returns 404 for an unknown id and when deleting the same user twice", async ({ page }) => {
    const user = uniqueUser("del-twice");
    await loginAsAdmin(page);
    const created = await createUserViaApi(page, user);

    const unknown = await page.request.delete("/api/users/999999999");
    expect(unknown.status()).toBe(404);
    expect((await unknown.json()).error).toBe("User not found");

    expect((await page.request.delete(`/api/users/${created.id}`)).status()).toBe(204);
    const again = await page.request.delete(`/api/users/${created.id}`);
    expect(again.status()).toBe(404);
    expect((await again.json()).error).toBe("User not found");
  });

  test("a deleted user cannot be edited and their email stays taken", async ({ page }) => {
    const user = uniqueUser("del-gone");
    await loginAsAdmin(page);
    const created = await createUserViaApi(page, user);
    expect((await page.request.delete(`/api/users/${created.id}`)).status()).toBe(204);

    const put = await page.request.put(`/api/users/${created.id}`, {
      data: { name: user.name, email: user.email, password: "" },
    });
    expect(put.status()).toBe(404);

    const post = await page.request.post("/api/users", { data: { ...uniqueUser("reuse"), email: user.email } });
    expect(post.status()).toBe(409);
    expect((await post.json()).error).toBe("Email already exists");

    const { users } = await (await page.request.get("/api/users")).json();
    expect(users.map((u: { email: string }) => u.email)).not.toContain(user.email);
  });
});
