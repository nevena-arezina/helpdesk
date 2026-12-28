import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import axios from "axios";
import { renderWithQuery } from "@/test/render";
import UsersPage from "./UsersPage";

vi.mock("axios");
const mockedAxios = vi.mocked(axios, { deep: true });

beforeEach(() => {
  vi.resetAllMocks();
  mockedAxios.get.mockResolvedValue({ data: { users: [] } });
});

describe("UsersPage", () => {
  it("shows the heading, a New User button and the users table", async () => {
    renderWithQuery(<UsersPage />);

    expect(screen.getByRole("heading", { name: "Users" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New User" })).toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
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
});
