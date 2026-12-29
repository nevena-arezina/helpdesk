import { screen, within } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import axios from "axios";
import type { TicketStats } from "core/schemas/tickets.ts";
import { renderWithQuery } from "@/test/render";
import Layout from "./Layout";

vi.mock("axios");
const mockedAxios = vi.mocked(axios, { deep: true });

const session = vi.hoisted(() => ({ user: { name: "Jane Doe", role: "agent" } }));
vi.mock("@/lib/auth-client", () => ({
  useSession: () => ({ data: session }),
  signOut: vi.fn(),
}));

const stats: TicketStats = {
  totalTickets: 120,
  openTickets: 1284,
  resolvedByAI: 10,
  aiResolutionRate: 50,
  avgResolutionTime: 3600,
};

beforeEach(() => {
  vi.resetAllMocks();
  session.user.role = "agent";
  mockedAxios.get.mockResolvedValue({ data: stats });
});

describe("Layout", () => {
  it("shows how many tickets are open next to Tickets", async () => {
    renderWithQuery(<Layout />);

    const tickets = screen.getByRole("link", { name: /^Tickets/ });
    expect(await within(tickets).findByText("1,284")).toBeInTheDocument();
    expect(tickets).toHaveTextContent("Tickets 1,284 open");
    expect(mockedAxios.get).toHaveBeenCalledWith("/api/tickets/stats");
  });

  it("shows the signed-in user and a sign out button", () => {
    renderWithQuery(<Layout />);

    expect(screen.getByText("Jane Doe")).toBeInTheDocument();
    expect(screen.getByText("JD")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
  });

  it("links to Users for admins only", () => {
    const { unmount } = renderWithQuery(<Layout />);
    expect(screen.queryByRole("link", { name: "Users" })).not.toBeInTheDocument();
    unmount();

    session.user.role = "admin";
    renderWithQuery(<Layout />);
    expect(screen.getByRole("link", { name: "Users" })).toBeInTheDocument();
  });
});
