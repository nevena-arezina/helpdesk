import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import axios from "axios";
import { Role } from "core/constants/role.ts";
import { renderWithQuery } from "@/test/render";
import UsersTable, { formatDate, initials } from "./UsersTable";

vi.mock("axios");
const mockedAxios = vi.mocked(axios, { deep: true });

const mockUsers = [
  {
    id: "1",
    name: "Alice Admin",
    email: "alice@example.com",
    role: Role.admin,
    createdAt: "2025-01-15T00:00:00.000Z",
  },
  {
    id: "2",
    name: "Bob Agent",
    email: "bob@example.com",
    role: Role.agent,
    createdAt: "2025-02-20T00:00:00.000Z",
  },
];

function renderTable() {
  const props = { onCreate: vi.fn(), onEdit: vi.fn(), onDelete: vi.fn() };
  renderWithQuery(<UsersTable {...props} />);
  return { ...props, user: userEvent.setup() };
}

const rowFor = (name: string) => screen.getByText(name).closest("tr")!;

beforeEach(() => {
  vi.resetAllMocks();
});

describe("UsersTable", () => {
  it("shows skeleton rows while loading", () => {
    mockedAxios.get.mockReturnValue(new Promise(() => {}));
    renderTable();

    expect(screen.getByText("All users")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "User" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Role" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Created" })).toBeInTheDocument();
    expect(screen.getAllByRole("row")).toHaveLength(6); // header + 5 skeleton rows
    expect(document.querySelector("[data-slot='skeleton']")).toBeInTheDocument();
  });

  it("shows each user's name, email, initials and role after loading", async () => {
    mockedAxios.get.mockResolvedValue({ data: { users: mockUsers } });
    renderTable();

    await screen.findByText("Alice Admin");
    const alice = within(rowFor("Alice Admin"));
    expect(alice.getByText("alice@example.com")).toBeInTheDocument();
    expect(alice.getByText("AA")).toBeInTheDocument();
    expect(alice.getByText("admin")).toBeInTheDocument();

    const bob = within(rowFor("Bob Agent"));
    expect(bob.getByText("bob@example.com")).toBeInTheDocument();
    expect(bob.getByText("BA")).toBeInTheDocument();
    expect(bob.getByText("agent")).toBeInTheDocument();

    expect(document.querySelector("[data-slot='skeleton']")).not.toBeInTheDocument();
  });

  it("shows how many users there are", async () => {
    mockedAxios.get.mockResolvedValue({ data: { users: mockUsers } });
    renderTable();
    expect(await screen.findByText("2 users")).toBeInTheDocument();
  });

  it("says '1 user' for a single user", async () => {
    mockedAxios.get.mockResolvedValue({ data: { users: [mockUsers[0]] } });
    renderTable();
    expect(await screen.findByText("1 user")).toBeInTheDocument();
  });

  it("shows the created date in medium date style", async () => {
    mockedAxios.get.mockResolvedValue({ data: { users: [mockUsers[0]] } });
    renderTable();

    const expected = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(
      new Date("2025-01-15T00:00:00.000Z"),
    );
    expect(await screen.findByText(expected)).toBeInTheDocument();
  });

  it("shows an error alert when the request fails", async () => {
    mockedAxios.get.mockRejectedValue(new Error("Network Error"));
    renderTable();

    expect(await screen.findByText("Failed to fetch users")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("shows an empty state with a New User button when there are no users", async () => {
    mockedAxios.get.mockResolvedValue({ data: { users: [] } });
    const { user, onCreate } = renderTable();

    expect(await screen.findByText("No users yet")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "New User" }));
    expect(onCreate).toHaveBeenCalledTimes(1);
  });

  it("calls axios.get with /api/users", async () => {
    mockedAxios.get.mockResolvedValue({ data: { users: [] } });
    renderTable();

    await waitFor(() => {
      expect(mockedAxios.get).toHaveBeenCalledWith("/api/users");
    });
  });

  it("shows an edit button for each user", async () => {
    mockedAxios.get.mockResolvedValue({ data: { users: mockUsers } });
    renderTable();

    expect(await screen.findByRole("button", { name: "Edit Alice Admin" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit Bob Agent" })).toBeInTheDocument();
  });

  it("calls onEdit with the clicked user", async () => {
    mockedAxios.get.mockResolvedValue({ data: { users: mockUsers } });
    const { user, onEdit } = renderTable();

    await user.click(await screen.findByRole("button", { name: "Edit Bob Agent" }));

    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onEdit).toHaveBeenCalledWith(mockUsers[1]);
  });

  it("shows a delete button for agents but not for admins", async () => {
    mockedAxios.get.mockResolvedValue({ data: { users: mockUsers } });
    renderTable();

    expect(await screen.findByRole("button", { name: "Delete Bob Agent" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete Alice Admin" })).not.toBeInTheDocument();
    // Admins can still be edited.
    expect(screen.getByRole("button", { name: "Edit Alice Admin" })).toBeInTheDocument();
  });

  it("calls onDelete with the clicked user", async () => {
    mockedAxios.get.mockResolvedValue({ data: { users: mockUsers } });
    const { user, onDelete, onEdit } = renderTable();

    await user.click(await screen.findByRole("button", { name: "Delete Bob Agent" }));

    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onDelete).toHaveBeenCalledWith(mockUsers[1]);
    expect(onEdit).not.toHaveBeenCalled();
  });

  it("shows a tooltip when hovering the action buttons", async () => {
    mockedAxios.get.mockResolvedValue({ data: { users: mockUsers } });
    const { user } = renderTable();

    await user.hover(await screen.findByRole("button", { name: "Edit Bob Agent" }));
    expect(await screen.findByText("Edit")).toBeInTheDocument();
    await user.unhover(screen.getByRole("button", { name: "Edit Bob Agent" }));

    await user.hover(screen.getByRole("button", { name: "Delete Bob Agent" }));
    expect(await screen.findByText("Delete")).toBeInTheDocument();
  });
});

describe("initials", () => {
  it("uses the first letters of the first and last words", () => {
    expect(initials("Alice Admin")).toBe("AA");
    expect(initials("mary jane watson")).toBe("MW");
  });

  it("uses one letter for a single name and ignores extra spaces", () => {
    expect(initials("Cher")).toBe("C");
    expect(initials("  bob   agent ")).toBe("BA");
  });
});

describe("formatDate", () => {
  it("formats an ISO date in medium date style", () => {
    const iso = "2025-02-20T00:00:00.000Z";
    expect(formatDate(iso)).toBe(
      new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(iso)),
    );
  });
});
