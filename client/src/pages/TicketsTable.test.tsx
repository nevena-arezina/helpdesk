import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import axios from "axios";
import { renderWithQuery } from "@/test/render";
import type { TicketListQuery } from "core/schemas/tickets.ts";
import { formatDate, pageRange } from "@/lib/format";
import TicketsTable, { type Ticket } from "./TicketsTable";

vi.mock("axios");
const mockedAxios = vi.mocked(axios, { deep: true });

// What the API returns: one page of tickets and the total across all pages.
const response = (tickets: unknown[], total = tickets.length, page = 1) => ({
  data: { tickets, total, page, pageSize: 10 },
});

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
    mockedAxios.get.mockResolvedValue(response(mockTickets));
    renderWithQuery(<TicketsTable />);

    await screen.findByText("Cannot log in to my account");
    expect(mockedAxios.get).toHaveBeenCalledTimes(1);
    expect(mockedAxios.get).toHaveBeenCalledWith("/api/tickets", {
      params: { sortBy: "createdAt", sortOrder: "desc", page: 1, pageSize: 10 },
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

  it("links each subject to its ticket's detail page", async () => {
    mockedAxios.get.mockResolvedValue(response(mockTickets));
    renderWithQuery(<TicketsTable />);

    const link = await screen.findByRole("link", { name: "Cannot log in to my account" });
    expect(link).toHaveAttribute("href", "/tickets/3");
  });

  it("shows each ticket's subject, sender, status and date after loading", async () => {
    mockedAxios.get.mockResolvedValue(response(mockTickets));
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
    mockedAxios.get.mockResolvedValue(response(mockTickets));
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
    mockedAxios.get.mockResolvedValue(response(mockTickets));
    renderWithQuery(<TicketsTable />);

    await screen.findByText("Cannot log in to my account");
    expect(rowFor("Cannot log in to my account").getByText("technical question")).toBeInTheDocument();
    expect(rowFor("Refund for order #123").getByText("refund request")).toBeInTheDocument();
  });

  it("shows a dash when a ticket has no category", async () => {
    mockedAxios.get.mockResolvedValue(response(mockTickets));
    renderWithQuery(<TicketsTable />);

    await screen.findByText("How do I reset my password?");
    expect(rowFor("How do I reset my password?").getByText("—")).toBeInTheDocument();
  });

  it("shows the ticket count", async () => {
    mockedAxios.get.mockResolvedValue(response(mockTickets));
    renderWithQuery(<TicketsTable />);

    expect(await screen.findByText("3 tickets")).toBeInTheDocument();
  });

  it("uses the singular for one ticket", async () => {
    mockedAxios.get.mockResolvedValue(response([mockTickets[0]]));
    renderWithQuery(<TicketsTable />);

    expect(await screen.findByText("1 ticket")).toBeInTheDocument();
  });

  it("shows an empty state when there are no tickets", async () => {
    mockedAxios.get.mockResolvedValue(response([]));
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
      mockedAxios.get.mockResolvedValue(response(mockTickets));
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
      await waitFor(() => expect(lastParams()).toEqual({ sortBy: "subject", sortOrder: "asc", page: 1, pageSize: 10 }));
      expect(header("Subject")).toHaveAttribute("aria-sort", "ascending");

      await user.click(screen.getByRole("button", { name: "Subject" }));
      await waitFor(() => expect(lastParams()).toEqual({ sortBy: "subject", sortOrder: "desc", page: 1, pageSize: 10 }));
      expect(header("Subject")).toHaveAttribute("aria-sort", "descending");

      // A third click goes back to ascending rather than clearing the sort.
      await user.click(screen.getByRole("button", { name: "Subject" }));
      await waitFor(() => expect(lastParams()).toEqual({ sortBy: "subject", sortOrder: "asc", page: 1, pageSize: 10 }));
    });

    it("switches Created to oldest first when clicked", async () => {
      const user = await renderLoaded();
      await user.click(screen.getByRole("button", { name: "Created" }));

      await waitFor(() => expect(lastParams()).toEqual({ sortBy: "createdAt", sortOrder: "asc", page: 1, pageSize: 10 }));
      expect(header("Created")).toHaveAttribute("aria-sort", "ascending");
    });

    it("shows rows in the order the server returns them", async () => {
      const user = await renderLoaded();
      mockedAxios.get.mockResolvedValue(response([...mockTickets].reverse()));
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

  describe("pagination", () => {
    // 25 matching tickets: pages of 10, 10 and 5.
    const manyTickets: Ticket[] = Array.from({ length: 25 }, (_, i) => ({
      ...mockTickets[0]!,
      id: 100 - i,
      subject: `Ticket ${i + 1}`,
    }));

    const lastParams = () =>
      mockedAxios.get.mock.lastCall?.[1]?.params as TicketListQuery | undefined;
    const button = (name: string) => screen.getByRole("button", { name });

    async function renderPaged(total = manyTickets.length) {
      mockedAxios.get.mockImplementation(async (_url, config) => {
        const { page = 1, pageSize = 10 } = config?.params as TicketListQuery;
        const start = (page - 1) * pageSize;
        return response(manyTickets.slice(start, start + pageSize).slice(0, total), total, page);
      });
      renderWithQuery(<TicketsTable />);
      await screen.findByText("Ticket 1");
      return userEvent.setup();
    }

    it("asks for the first page of 10 tickets", async () => {
      await renderPaged();

      expect(lastParams()).toMatchObject({ page: 1, pageSize: 10 });
      expect(screen.getAllByRole("row")).toHaveLength(11); // header + 10 tickets
    });

    it("shows the total and where this page sits in it", async () => {
      await renderPaged();

      expect(screen.getByText("25 tickets")).toBeInTheDocument();
      expect(screen.getByText("Showing 1–10 of 25")).toBeInTheDocument();
      expect(screen.getByText("Page 1 of 3")).toBeInTheDocument();
    });

    it("can only go forward from the first page", async () => {
      await renderPaged();

      expect(button("First page")).toBeDisabled();
      expect(button("Previous page")).toBeDisabled();
      expect(button("Next page")).toBeEnabled();
      expect(button("Last page")).toBeEnabled();
    });

    it("loads the next and previous pages", async () => {
      const user = await renderPaged();

      await user.click(button("Next page"));
      expect(await screen.findByText("Ticket 11")).toBeInTheDocument();
      expect(lastParams()).toMatchObject({ page: 2 });
      expect(screen.getByText("Showing 11–20 of 25")).toBeInTheDocument();
      expect(screen.getByText("Page 2 of 3")).toBeInTheDocument();
      expect(screen.queryByText("Ticket 1")).not.toBeInTheDocument();

      await user.click(button("Previous page"));
      expect(await screen.findByText("Ticket 1")).toBeInTheDocument();
      expect(lastParams()).toMatchObject({ page: 1 });
    });

    it("jumps to the last page and back to the first", async () => {
      const user = await renderPaged();

      await user.click(button("Last page"));
      expect(await screen.findByText("Ticket 21")).toBeInTheDocument();
      expect(lastParams()).toMatchObject({ page: 3 });
      expect(screen.getByText("Showing 21–25 of 25")).toBeInTheDocument();
      expect(button("Next page")).toBeDisabled();
      expect(button("Last page")).toBeDisabled();

      await user.click(button("First page"));
      expect(await screen.findByText("Ticket 1")).toBeInTheDocument();
      expect(lastParams()).toMatchObject({ page: 1 });
    });

    it("disables every page button when everything fits on one page", async () => {
      await renderPaged(4);

      expect(screen.getByText("Page 1 of 1")).toBeInTheDocument();
      for (const name of ["First page", "Previous page", "Next page", "Last page"]) {
        expect(button(name)).toBeDisabled();
      }
    });

    it("goes back to the first page when the sort changes", async () => {
      const user = await renderPaged();
      await user.click(button("Next page"));
      await screen.findByText("Ticket 11");

      await user.click(button("Subject"));
      await waitFor(() => expect(lastParams()).toMatchObject({ sortBy: "subject", page: 1 }));
      expect(await screen.findByText("Page 1 of 3")).toBeInTheDocument();
    });

    it("hides the page controls when there are no tickets", async () => {
      mockedAxios.get.mockResolvedValue(response([]));
      renderWithQuery(<TicketsTable />);

      await screen.findByText("No tickets yet");
      expect(screen.queryByRole("navigation", { name: "Pagination" })).not.toBeInTheDocument();
    });
  });
});

describe("pageRange", () => {
  it("describes a full page", () => {
    expect(pageRange({ pageIndex: 0, pageSize: 10 }, 95)).toBe("Showing 1–10 of 95");
    expect(pageRange({ pageIndex: 3, pageSize: 10 }, 95)).toBe("Showing 31–40 of 95");
  });

  it("stops at the total on the last page", () => {
    expect(pageRange({ pageIndex: 9, pageSize: 10 }, 95)).toBe("Showing 91–95 of 95");
    expect(pageRange({ pageIndex: 0, pageSize: 10 }, 1)).toBe("Showing 1–1 of 1");
  });
});
