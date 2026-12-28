import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import axios from "axios";
import { renderWithQuery } from "@/test/render";
import type { TicketListQuery } from "core/schemas/tickets.ts";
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
  it("fetches tickets newest first by default", async () => {
    mockedAxios.get.mockResolvedValue({ data: { tickets: mockTickets } });
    renderWithQuery(<TicketsTable />);

    await screen.findByText("Cannot log in to my account");
    expect(mockedAxios.get).toHaveBeenCalledTimes(1);
    expect(mockedAxios.get).toHaveBeenCalledWith("/api/tickets", {
      params: { sortBy: "createdAt", sortOrder: "desc" },
    });
  });

  it("shows the column headers and skeleton rows while loading", () => {
    mockedAxios.get.mockReturnValue(new Promise(() => {}));
    renderWithQuery(<TicketsTable />);

    expect(screen.getByText("All tickets")).toBeInTheDocument();
    for (const name of ["Subject", "Sender", "Status", "Category", "Created"]) {
      expect(screen.getByRole("columnheader", { name })).toBeInTheDocument();
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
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

  describe("sorting", () => {
    const lastParams = () =>
      mockedAxios.get.mock.lastCall?.[1]?.params as TicketListQuery | undefined;
    const header = (name: string) => screen.getByRole("columnheader", { name });

    async function renderLoaded() {
      mockedAxios.get.mockResolvedValue({ data: { tickets: mockTickets } });
      renderWithQuery(<TicketsTable />);
      await screen.findByText("Cannot log in to my account");
      return userEvent.setup();
    }

    it("marks Created as sorted descending by default", async () => {
      await renderLoaded();

      expect(header("Created")).toHaveAttribute("aria-sort", "descending");
      for (const name of ["Subject", "Sender", "Status", "Category"]) {
        expect(header(name)).not.toHaveAttribute("aria-sort");
      }
    });

    it.each([
      ["Subject", "subject"],
      ["Sender", "senderName"],
      ["Status", "status"],
      ["Category", "category"],
    ])("asks the server to sort by %s when its header is clicked", async (name, sortBy) => {
      const user = await renderLoaded();
      await user.click(screen.getByRole("button", { name }));

      await waitFor(() => expect(lastParams()?.sortBy).toBe(sortBy));
      expect(header(name)).toHaveAttribute("aria-sort", lastParams()!.sortOrder === "asc" ? "ascending" : "descending");
      expect(header("Created")).not.toHaveAttribute("aria-sort");
    });

    it("flips the direction when the same header is clicked again", async () => {
      const user = await renderLoaded();
      await user.click(screen.getByRole("button", { name: "Subject" }));
      await waitFor(() => expect(lastParams()).toEqual({ sortBy: "subject", sortOrder: "asc" }));
      expect(header("Subject")).toHaveAttribute("aria-sort", "ascending");

      await user.click(screen.getByRole("button", { name: "Subject" }));
      await waitFor(() => expect(lastParams()).toEqual({ sortBy: "subject", sortOrder: "desc" }));
      expect(header("Subject")).toHaveAttribute("aria-sort", "descending");

      // A third click goes back to ascending rather than clearing the sort.
      await user.click(screen.getByRole("button", { name: "Subject" }));
      await waitFor(() => expect(lastParams()).toEqual({ sortBy: "subject", sortOrder: "asc" }));
    });

    it("switches Created to oldest first when clicked", async () => {
      const user = await renderLoaded();
      await user.click(screen.getByRole("button", { name: "Created" }));

      await waitFor(() => expect(lastParams()).toEqual({ sortBy: "createdAt", sortOrder: "asc" }));
      expect(header("Created")).toHaveAttribute("aria-sort", "ascending");
    });

    it("shows rows in the order the server returns them", async () => {
      const user = await renderLoaded();
      mockedAxios.get.mockResolvedValue({ data: { tickets: [...mockTickets].reverse() } });
      await user.click(screen.getByRole("button", { name: "Created" }));

      await waitFor(() => {
        const [, ...rows] = screen.getAllByRole("row");
        expect(rows.map((row) => within(row).getAllByRole("cell")[0]!.textContent)).toEqual([
          "How do I reset my password?",
          "Refund for order #123",
          "Cannot log in to my account",
        ]);
      });
    });

    it("keeps the current rows on screen while the new order loads", async () => {
      const user = await renderLoaded();
      mockedAxios.get.mockReturnValue(new Promise(() => {}));
      await user.click(screen.getByRole("button", { name: "Subject" }));

      await waitFor(() => expect(lastParams()?.sortBy).toBe("subject"));
      expect(screen.getByText("Cannot log in to my account")).toBeInTheDocument();
      expect(document.querySelector("[data-slot='skeleton']")).not.toBeInTheDocument();
    });
  });
});
