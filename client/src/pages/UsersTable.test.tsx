import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import axios from "axios";
import { Role } from "core/constants/role.ts";
import { renderWithQuery } from "@/test/render";
import UsersTable from "./UsersTable";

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

beforeEach(() => {
  vi.resetAllMocks();
});

describe("UsersTable", () => {
  it("should show skeleton rows while loading", () => {
    mockedAxios.get.mockReturnValue(new Promise(() => {}));
    renderWithQuery(<UsersTable onEdit={vi.fn()} onDelete={vi.fn()} />);

    expect(screen.getByText("Name")).toBeInTheDocument();
    expect(screen.getByText("Email")).toBeInTheDocument();
    expect(screen.getByText("Role")).toBeInTheDocument();
    expect(screen.getByText("Created")).toBeInTheDocument();
    expect(document.querySelector("[data-slot='skeleton']")).toBeInTheDocument();
  });

  it("should display users in a table after loading", async () => {
    mockedAxios.get.mockResolvedValue({ data: { users: mockUsers } });
    renderWithQuery(<UsersTable onEdit={vi.fn()} onDelete={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText("Alice Admin")).toBeInTheDocument();
    });

    expect(screen.getByText("alice@example.com")).toBeInTheDocument();
    expect(screen.getByText("admin")).toBeInTheDocument();
    expect(screen.getByText("Bob Agent")).toBeInTheDocument();
    expect(screen.getByText("bob@example.com")).toBeInTheDocument();
    expect(screen.getByText("agent")).toBeInTheDocument();
    expect(document.querySelector("[data-slot='skeleton']")).not.toBeInTheDocument();
  });

  it("should format createdAt as a locale date string", async () => {
    mockedAxios.get.mockResolvedValue({ data: { users: [mockUsers[0]] } });
    renderWithQuery(<UsersTable onEdit={vi.fn()} onDelete={vi.fn()} />);

    const expectedDate = new Date("2025-01-15T00:00:00.000Z").toLocaleDateString();
    await waitFor(() => {
      expect(screen.getByText(expectedDate)).toBeInTheDocument();
    });
  });

  it("should show an error alert when the request fails", async () => {
    mockedAxios.get.mockRejectedValue(new Error("Network Error"));
    renderWithQuery(<UsersTable onEdit={vi.fn()} onDelete={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText("Failed to fetch users")).toBeInTheDocument();
    });
  });

  it("should render an empty table body when there are no users", async () => {
    mockedAxios.get.mockResolvedValue({ data: { users: [] } });
    renderWithQuery(<UsersTable onEdit={vi.fn()} onDelete={vi.fn()} />);

    await waitFor(() => {
      expect(document.querySelector("[data-slot='skeleton']")).not.toBeInTheDocument();
    });

    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getAllByRole("row")).toHaveLength(1); // header row only
  });

  it("should call axios.get with /api/users", async () => {
    mockedAxios.get.mockResolvedValue({ data: { users: [] } });
    renderWithQuery(<UsersTable onEdit={vi.fn()} onDelete={vi.fn()} />);

    await waitFor(() => {
      expect(mockedAxios.get).toHaveBeenCalledWith("/api/users");
    });
  });

  it("shows an edit button for each user", async () => {
    mockedAxios.get.mockResolvedValue({ data: { users: mockUsers } });
    renderWithQuery(<UsersTable onEdit={vi.fn()} onDelete={vi.fn()} />);

    expect(await screen.findByRole("button", { name: "Edit Alice Admin" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit Bob Agent" })).toBeInTheDocument();
  });

  it("calls onEdit with the clicked user", async () => {
    mockedAxios.get.mockResolvedValue({ data: { users: mockUsers } });
    const onEdit = vi.fn();
    const user = userEvent.setup();
    renderWithQuery(<UsersTable onEdit={onEdit} onDelete={vi.fn()} />);

    await user.click(await screen.findByRole("button", { name: "Edit Bob Agent" }));

    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onEdit).toHaveBeenCalledWith(mockUsers[1]);
  });

  it("shows a delete button for agents but not for admins", async () => {
    mockedAxios.get.mockResolvedValue({ data: { users: mockUsers } });
    renderWithQuery(<UsersTable onEdit={vi.fn()} onDelete={vi.fn()} />);

    expect(await screen.findByRole("button", { name: "Delete Bob Agent" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete Alice Admin" })).not.toBeInTheDocument();
    // Admins can still be edited.
    expect(screen.getByRole("button", { name: "Edit Alice Admin" })).toBeInTheDocument();
  });

  it("calls onDelete with the clicked user", async () => {
    mockedAxios.get.mockResolvedValue({ data: { users: mockUsers } });
    const onDelete = vi.fn();
    const onEdit = vi.fn();
    const user = userEvent.setup();
    renderWithQuery(<UsersTable onEdit={onEdit} onDelete={onDelete} />);

    await user.click(await screen.findByRole("button", { name: "Delete Bob Agent" }));

    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onDelete).toHaveBeenCalledWith(mockUsers[1]);
    expect(onEdit).not.toHaveBeenCalled();
  });
});
