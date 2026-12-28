import { screen, within } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import axios from "axios";
import { renderWithQuery } from "@/test/render";
import TicketsTable, { type Ticket } from "./TicketsTable";
import { formatDate } from "./UsersTable";

vi.mock("axios");
const mockedAxios = vi.mocked(axios, { deep: true });

// Newest first, as the server returns them.
const mockTickets: Ticket[] = [
  {
    id: 3,
    subject: "Cannot log in to my account",
    status: "open",
    category: "technical_question",
    senderName: "Alice Smith",
    senderEmail: "alice@example.com",
    createdAt: "2025-03-01T10:00:00.000Z",
  },
  {
    id: 2,
    subject: "Refund for order #123",
    status: "resolved",
    category: "refund_request",
    senderName: "Bob Jones",
    senderEmail: "bob@example.com",
    createdAt: "2025-02-28T08:00:00.000Z",
  },
  {
    id: 1,
    subject: "How do I reset my password?",
    status: "closed",
    category: null,
    senderName: "Charlie Brown",
    senderEmail: "charlie@example.com",
    createdAt: "2025-02-27T14:00:00.000Z",
  },
];

const rowFor = (subject: string) => within(screen.getByText(subject).closest("tr")!);

beforeEach(() => {
  vi.resetAllMocks();
});

describe("TicketsTable", () => {
  it("fetches tickets from /api/tickets", async () => {
    mockedAxios.get.mockResolvedValue({ data: { tickets: mockTickets } });
    renderWithQuery(<TicketsTable />);

    await screen.findByText("Cannot log in to my account");
    expect(mockedAxios.get).toHaveBeenCalledWith("/api/tickets");
  });

  it("shows the column headers and skeleton rows while loading", () => {
    mockedAxios.get.mockReturnValue(new Promise(() => {}));
    renderWithQuery(<TicketsTable />);

    expect(screen.getByText("All tickets")).toBeInTheDocument();
    for (const name of ["Subject", "Sender", "Status", "Category", "Created"]) {
      expect(screen.getByRole("columnheader", { name })).toBeInTheDocument();
    }
    expect(screen.getAllByRole("row")).toHaveLength(6); // header + 5 skeleton rows
    expect(document.querySelector("[data-slot='skeleton']")).toBeInTheDocument();
  });

  it("shows each ticket's subject, sender, status and date after loading", async () => {
    mockedAxios.get.mockResolvedValue({ data: { tickets: mockTickets } });
    renderWithQuery(<TicketsTable />);

    await screen.findByText("Cannot log in to my account");
    const alice = rowFor("Cannot log in to my account");
    expect(alice.getByText("Alice Smith")).toBeInTheDocument();
    expect(alice.getByText("alice@example.com")).toBeInTheDocument();
    expect(alice.getByText("open")).toBeInTheDocument();
    expect(alice.getByText(formatDate("2025-03-01T10:00:00.000Z"))).toBeInTheDocument();

    expect(rowFor("Refund for order #123").getByText("resolved")).toBeInTheDocument();
    expect(rowFor("How do I reset my password?").getByText("closed")).toBeInTheDocument();
    expect(document.querySelector("[data-slot='skeleton']")).not.toBeInTheDocument();
  });

  it("keeps the server's order, newest first", async () => {
    mockedAxios.get.mockResolvedValue({ data: { tickets: mockTickets } });
    renderWithQuery(<TicketsTable />);

    await screen.findByText("Cannot log in to my account");
    const [, ...rows] = screen.getAllByRole("row");
    expect(rows.map((row) => within(row).getAllByRole("cell")[0]!.textContent)).toEqual([
      "Cannot log in to my account",
      "Refund for order #123",
      "How do I reset my password?",
    ]);
  });

  it("shows the category with spaces instead of underscores", async () => {
    mockedAxios.get.mockResolvedValue({ data: { tickets: mockTickets } });
    renderWithQuery(<TicketsTable />);

    await screen.findByText("Cannot log in to my account");
    expect(rowFor("Cannot log in to my account").getByText("technical question")).toBeInTheDocument();
    expect(rowFor("Refund for order #123").getByText("refund request")).toBeInTheDocument();
  });

  it("shows a dash when a ticket has no category", async () => {
    mockedAxios.get.mockResolvedValue({ data: { tickets: mockTickets } });
    renderWithQuery(<TicketsTable />);

    await screen.findByText("How do I reset my password?");
    expect(rowFor("How do I reset my password?").getByText("—")).toBeInTheDocument();
  });

  it("shows the ticket count", async () => {
    mockedAxios.get.mockResolvedValue({ data: { tickets: mockTickets } });
    renderWithQuery(<TicketsTable />);

    expect(await screen.findByText("3 tickets")).toBeInTheDocument();
  });

  it("uses the singular for one ticket", async () => {
    mockedAxios.get.mockResolvedValue({ data: { tickets: [mockTickets[0]] } });
    renderWithQuery(<TicketsTable />);

    expect(await screen.findByText("1 ticket")).toBeInTheDocument();
  });

  it("shows an empty state when there are no tickets", async () => {
    mockedAxios.get.mockResolvedValue({ data: { tickets: [] } });
    renderWithQuery(<TicketsTable />);

    expect(await screen.findByText("No tickets yet")).toBeInTheDocument();
    expect(
      screen.getByText("Emails sent to your support address will show up here."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("shows an error instead of the table when the request fails", async () => {
    mockedAxios.get.mockRejectedValue(new Error("Network Error"));
    renderWithQuery(<TicketsTable />);

    expect(await screen.findByText("Failed to fetch tickets")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});
