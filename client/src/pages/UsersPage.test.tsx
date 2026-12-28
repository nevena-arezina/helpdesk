import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import axios from "axios";
import { renderWithQuery } from "@/test/render";
import UsersPage from "./UsersPage";

vi.mock("axios");
const mockedAxios = vi.mocked(axios, { deep: true });

const admin = {
  id: "1",
  name: "Alice Admin",
  email: "alice@example.com",
  role: "admin",
  createdAt: "2025-01-15T00:00:00.000Z",
};

beforeEach(() => {
  vi.resetAllMocks();
  mockedAxios.get.mockResolvedValue({ data: { users: [admin] } });
});

describe("UsersPage", () => {
  it("shows the heading, a New User button and the users table", async () => {
    renderWithQuery(<UsersPage />);

    expect(screen.getByRole("heading", { name: "Users" })).toBeInTheDocument();
    expect(screen.getByText("Manage who can sign in to the helpdesk.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New User" })).toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(await screen.findByText("Alice Admin")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("explains in the Create User dialog that new users are agents", async () => {
    const user = userEvent.setup();
    renderWithQuery(<UsersPage />);

    await user.click(screen.getByRole("button", { name: "New User" }));

    const dialog = await screen.findByRole("dialog", { name: "Create User" });
    expect(dialog).toHaveAccessibleDescription(
      "New users join as agents and can sign in right away.",
    );
  });

  it("opens the Create User dialog from the empty state", async () => {
    mockedAxios.get.mockResolvedValue({ data: { users: [] } });
    const user = userEvent.setup();
    renderWithQuery(<UsersPage />);

    await screen.findByText("No users yet");
    const buttons = screen.getAllByRole("button", { name: "New User" });
    expect(buttons).toHaveLength(2); // page header + empty state
    await user.click(buttons[1]!);

    expect(await screen.findByRole("dialog", { name: "Create User" })).toBeInTheDocument();
  });

  it("opens the Create User dialog when New User is clicked", async () => {
    const user = userEvent.setup();
    renderWithQuery(<UsersPage />);

    await user.click(screen.getByRole("button", { name: "New User" }));

    const dialog = await screen.findByRole("dialog", { name: "Create User" });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
  });

  it("hides the dialog when Escape is pressed", async () => {
    const user = userEvent.setup();
    renderWithQuery(<UsersPage />);

    await user.click(screen.getByRole("button", { name: "New User" }));
    await screen.findByRole("dialog", { name: "Create User" });

    await user.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });

  it("hides the dialog when clicking outside it", async () => {
    const user = userEvent.setup();
    renderWithQuery(<UsersPage />);

    await user.click(screen.getByRole("button", { name: "New User" }));
    await screen.findByRole("dialog", { name: "Create User" });

    // The backdrop covers everything outside the dialog.
    const backdrop = document.querySelector<HTMLElement>("[data-slot='dialog-overlay']");
    expect(backdrop).toBeInTheDocument();
    await user.click(backdrop!);

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });

  it("stays open when clicking inside the dialog", async () => {
    const user = userEvent.setup();
    renderWithQuery(<UsersPage />);

    await user.click(screen.getByRole("button", { name: "New User" }));
    const dialog = await screen.findByRole("dialog", { name: "Create User" });

    await user.click(screen.getByText("Create User", { selector: "h2" }));
    await user.click(screen.getByLabelText("Name"));

    expect(dialog).toBeInTheDocument();
  });

  it("closes the dialog and refetches users after a user is created", async () => {
    mockedAxios.post.mockResolvedValue({ data: { user: { id: "3" } } });
    const user = userEvent.setup();
    renderWithQuery(<UsersPage />);
    await waitFor(() => expect(mockedAxios.get).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole("button", { name: "New User" }));
    await screen.findByRole("dialog");
    await user.type(screen.getByLabelText("Name"), "Carol Agent");
    await user.type(screen.getByLabelText("Email"), "carol@example.com");
    await user.type(screen.getByLabelText("Password"), "password123");
    await user.click(screen.getByRole("button", { name: "Create User" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(mockedAxios.get).toHaveBeenCalledTimes(2);
  });

  it("keeps the dialog open when the form is invalid", async () => {
    const user = userEvent.setup();
    renderWithQuery(<UsersPage />);

    await user.click(screen.getByRole("button", { name: "New User" }));
    await screen.findByRole("dialog");
    await user.click(screen.getByRole("button", { name: "Create User" }));

    expect(await screen.findByText("Invalid email address")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });

  describe("editing", () => {
    const users = [
      { id: "1", name: "Alice Admin", email: "alice@example.com", role: "admin", createdAt: "2025-01-15T00:00:00.000Z" },
      { id: "2", name: "Bob Agent", email: "bob@example.com", role: "agent", createdAt: "2025-02-20T00:00:00.000Z" },
    ];

    beforeEach(() => {
      mockedAxios.get.mockResolvedValue({ data: { users } });
    });

    it("opens the Edit User dialog filled in with the clicked user", async () => {
      const user = userEvent.setup();
      renderWithQuery(<UsersPage />);

      await user.click(await screen.findByRole("button", { name: "Edit Bob Agent" }));

      const dialog = await screen.findByRole("dialog", { name: "Edit User" });
      expect(dialog).toHaveAccessibleDescription(
        "Update this user's details. Leave the password blank to keep the current one.",
      );
      expect(screen.getByLabelText("Name")).toHaveValue("Bob Agent");
      expect(screen.getByLabelText("Email")).toHaveValue("bob@example.com");
      expect(screen.getByLabelText("Password")).toHaveValue("");
      expect(screen.getByRole("button", { name: "Save Changes" })).toBeInTheDocument();
    });

    it("saves to the clicked user, closes the dialog and refetches users", async () => {
      mockedAxios.put.mockResolvedValue({ data: { user: { id: "2" } } });
      const user = userEvent.setup();
      renderWithQuery(<UsersPage />);

      await user.click(await screen.findByRole("button", { name: "Edit Bob Agent" }));
      await screen.findByRole("dialog");
      await user.clear(screen.getByLabelText("Name"));
      await user.type(screen.getByLabelText("Name"), "Bob Builder");
      await user.click(screen.getByRole("button", { name: "Save Changes" }));

      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(mockedAxios.put).toHaveBeenCalledWith("/api/users/2", {
        name: "Bob Builder",
        email: "bob@example.com",
        password: "",
      });
      expect(mockedAxios.get).toHaveBeenCalledTimes(2);
    });

    it("shows each user's own details when switching between users", async () => {
      const user = userEvent.setup();
      renderWithQuery(<UsersPage />);

      await user.click(await screen.findByRole("button", { name: "Edit Alice Admin" }));
      await screen.findByRole("dialog", { name: "Edit User" });
      await user.type(screen.getByLabelText("Name"), " (unsaved)");
      await user.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

      await user.click(screen.getByRole("button", { name: "Edit Bob Agent" }));
      await screen.findByRole("dialog", { name: "Edit User" });
      expect(screen.getByLabelText("Name")).toHaveValue("Bob Agent");
      expect(screen.getByLabelText("Email")).toHaveValue("bob@example.com");
    });

    it("opens an empty Create User form after editing a user", async () => {
      const user = userEvent.setup();
      renderWithQuery(<UsersPage />);

      await user.click(await screen.findByRole("button", { name: "Edit Alice Admin" }));
      await screen.findByRole("dialog", { name: "Edit User" });
      await user.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

      await user.click(screen.getByRole("button", { name: "New User" }));
      await screen.findByRole("dialog", { name: "Create User" });
      expect(screen.getByLabelText("Name")).toHaveValue("");
      expect(screen.getByLabelText("Email")).toHaveValue("");
      expect(screen.getByRole("button", { name: "Create User" })).toBeInTheDocument();
    });
  });

  describe("deleting", () => {
    const users = [
      { id: "1", name: "Alice Admin", email: "alice@example.com", role: "admin", createdAt: "2025-01-15T00:00:00.000Z" },
      { id: "2", name: "Bob Agent", email: "bob@example.com", role: "agent", createdAt: "2025-02-20T00:00:00.000Z" },
      { id: "3", name: "Carol Agent", email: "carol@example.com", role: "agent", createdAt: "2025-03-10T00:00:00.000Z" },
    ];

    beforeEach(() => {
      mockedAxios.get.mockResolvedValue({ data: { users } });
    });

    it("asks for confirmation before deleting", async () => {
      const user = userEvent.setup();
      renderWithQuery(<UsersPage />);

      await user.click(await screen.findByRole("button", { name: "Delete Bob Agent" }));

      expect(await screen.findByRole("alertdialog", { name: "Delete User" })).toBeInTheDocument();
      expect(screen.getByText(/delete Bob Agent\?/)).toBeInTheDocument();
      expect(mockedAxios.delete).not.toHaveBeenCalled();
    });

    it("deletes the confirmed user, closes the dialog and refetches users", async () => {
      mockedAxios.delete.mockResolvedValue({ status: 204 });
      const user = userEvent.setup();
      renderWithQuery(<UsersPage />);
      await waitFor(() => expect(mockedAxios.get).toHaveBeenCalledTimes(1));

      await user.click(await screen.findByRole("button", { name: "Delete Carol Agent" }));
      await screen.findByRole("alertdialog");
      await user.click(screen.getByRole("button", { name: "Delete" }));

      await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
      expect(mockedAxios.delete).toHaveBeenCalledWith("/api/users/3");
      expect(mockedAxios.get).toHaveBeenCalledTimes(2);
    });

    it("does not delete when cancelled", async () => {
      const user = userEvent.setup();
      renderWithQuery(<UsersPage />);

      await user.click(await screen.findByRole("button", { name: "Delete Bob Agent" }));
      await screen.findByRole("alertdialog");
      await user.click(screen.getByRole("button", { name: "Cancel" }));

      await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
      expect(mockedAxios.delete).not.toHaveBeenCalled();
    });

    it("does not carry an error over to the next user", async () => {
      mockedAxios.isAxiosError.mockReturnValue(false);
      mockedAxios.delete.mockRejectedValueOnce(new Error("Network Error"));
      const user = userEvent.setup();
      renderWithQuery(<UsersPage />);

      await user.click(await screen.findByRole("button", { name: "Delete Bob Agent" }));
      await user.click(await screen.findByRole("button", { name: "Delete" }));
      expect(await screen.findByText("Failed to delete user")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Cancel" }));
      await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());

      await user.click(screen.getByRole("button", { name: "Delete Carol Agent" }));
      await screen.findByText(/delete Carol Agent\?/);
      expect(screen.queryByText("Failed to delete user")).not.toBeInTheDocument();
    });
  });
});
