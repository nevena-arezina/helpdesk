import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import axios from "axios";
import type { TicketListQuery } from "core/schemas/tickets.ts";
import { renderWithQuery } from "@/test/render";
import TicketsPage from "./TicketsPage";

vi.mock("axios");
const mockedAxios = vi.mocked(axios, { deep: true });

// What the API returns: one page of tickets and the total across all pages.
const response = (tickets: unknown[], total = tickets.length, page = 1) => ({
  data: { tickets, total, page, pageSize: 10 },
});

const ticket = {
  id: 1,
  subject: "Charged twice this month",
  status: "open",
  category: "refund_request",
  senderName: "Alice Smith",
  senderEmail: "alice@example.com",
  createdAt: "2025-03-01T10:00:00.000Z",
};

const lastParams = () =>
  mockedAxios.get.mock.lastCall?.[1]?.params as TicketListQuery | undefined;

async function pick(user: ReturnType<typeof userEvent.setup>, select: string, option: string) {
  await user.click(screen.getByRole("combobox", { name: select }));
  await user.click(await screen.findByRole("option", { name: option }));
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe("TicketsPage", () => {
  it("shows the page heading, the filters and the tickets table", async () => {
    mockedAxios.get.mockResolvedValue(response([ticket]));
    renderWithQuery(<TicketsPage />);

    expect(screen.getByRole("heading", { level: 1, name: "Tickets" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Filter by status" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Filter by category" })).toBeInTheDocument();
    expect(await screen.findByText("Charged twice this month")).toBeInTheDocument();
  });

  it("loads every ticket until a filter is picked", async () => {
    mockedAxios.get.mockResolvedValue(response([ticket]));
    renderWithQuery(<TicketsPage />);

    await screen.findByText("Charged twice this month");
    expect(lastParams()).toEqual({ sortBy: "createdAt", sortOrder: "desc", page: 1, pageSize: 10 });
  });

  it("asks the server for the picked status and category", async () => {
    mockedAxios.get.mockResolvedValue(response([ticket]));
    renderWithQuery(<TicketsPage />);
    const user = userEvent.setup();
    await screen.findByText("Charged twice this month");

    await pick(user, "Filter by status", "Open");
    await waitFor(() =>
      expect(lastParams()).toEqual({ sortBy: "createdAt", sortOrder: "desc", page: 1, pageSize: 10, status: "open" }),
    );

    await pick(user, "Filter by category", "Refund request");
    await waitFor(() =>
      expect(lastParams()).toEqual({
        sortBy: "createdAt",
        sortOrder: "desc", page: 1, pageSize: 10,
        status: "open",
        category: "refund_request",
      }),
    );
  });

  it("keeps the filters when the sort changes", async () => {
    mockedAxios.get.mockResolvedValue(response([ticket]));
    renderWithQuery(<TicketsPage />);
    const user = userEvent.setup();
    await screen.findByText("Charged twice this month");

    await pick(user, "Filter by status", "Closed");
    await user.click(screen.getByRole("button", { name: "Subject" }));

    await waitFor(() =>
      expect(lastParams()).toEqual({ sortBy: "subject", sortOrder: "asc", page: 1, pageSize: 10, status: "closed" }),
    );
  });

  it("shows 'No matching tickets' when the filters match nothing, and can clear them", async () => {
    mockedAxios.get.mockImplementation(async (_url, config) =>
      response((config?.params as TicketListQuery).status ? [] : [ticket]),
    );
    renderWithQuery(<TicketsPage />);
    const user = userEvent.setup();
    await screen.findByText("Charged twice this month");

    await pick(user, "Filter by status", "Resolved");
    expect(await screen.findByText("No matching tickets")).toBeInTheDocument();
    expect(screen.queryByText("No tickets yet")).not.toBeInTheDocument();

    // The empty state's button, not the one in the filter bar.
    const clearButtons = screen.getAllByRole("button", { name: "Clear filters" });
    expect(clearButtons).toHaveLength(2);
    await user.click(clearButtons[1]!);

    expect(await screen.findByText("Charged twice this month")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Filter by status" })).toHaveTextContent(
      "All statuses",
    );
    expect(lastParams()).toEqual({ sortBy: "createdAt", sortOrder: "desc", page: 1, pageSize: 10 });
  });

  describe("search", () => {
    const searchCalls = () =>
      mockedAxios.get.mock.calls
        .map(([, config]) => (config?.params as TicketListQuery).search)
        .filter(Boolean);

    async function renderLoaded() {
      mockedAxios.get.mockResolvedValue(response([ticket]));
      renderWithQuery(<TicketsPage />);
      await screen.findByText("Charged twice this month");
      return userEvent.setup();
    }

    it("searches once typing pauses, not on every key", async () => {
      const user = await renderLoaded();
      await user.type(screen.getByRole("searchbox", { name: "Search tickets" }), "refund");

      await waitFor(() => expect(lastParams()?.search).toBe("refund"));
      expect(searchCalls()).toEqual(["refund"]);
    });

    it("trims the search and combines it with the other filters", async () => {
      const user = await renderLoaded();
      await pick(user, "Filter by status", "Open");
      await user.type(screen.getByRole("searchbox", { name: "Search tickets" }), "  alice  ");

      await waitFor(() =>
        expect(lastParams()).toEqual({
          sortBy: "createdAt",
          sortOrder: "desc", page: 1, pageSize: 10,
          status: "open",
          search: "alice",
        }),
      );
    });

    it("doesn't search for blank text", async () => {
      const user = await renderLoaded();
      await user.type(screen.getByRole("searchbox", { name: "Search tickets" }), "   ");

      // Give the debounce time to pass.
      await new Promise((resolve) => setTimeout(resolve, 400));
      expect(searchCalls()).toEqual([]);
      expect(screen.queryByRole("button", { name: "Clear filters" })).not.toBeInTheDocument();
    });

    it("clears the search with Clear filters", async () => {
      const user = await renderLoaded();
      const box = screen.getByRole("searchbox", { name: "Search tickets" });
      await user.type(box, "refund");
      await waitFor(() => expect(lastParams()?.search).toBe("refund"));

      await user.click(screen.getByRole("button", { name: "Clear filters" }));

      expect(box).toHaveValue("");
      await waitFor(() => expect(lastParams()?.search).toBeUndefined());
    });
  });

  describe("pagination", () => {
    const tickets = Array.from({ length: 25 }, (_, i) => ({ ...ticket, id: i + 1, subject: `Ticket ${i + 1}` }));

    async function renderOnPage2() {
      mockedAxios.get.mockImplementation(async (_url, config) => {
        const { page = 1 } = config?.params as TicketListQuery;
        return response(tickets.slice((page - 1) * 10, page * 10), tickets.length, page);
      });
      renderWithQuery(<TicketsPage />);
      const user = userEvent.setup();
      await screen.findByText("Ticket 1");
      await user.click(screen.getByRole("button", { name: "Next page" }));
      await screen.findByText("Ticket 11");
      return user;
    }

    it("goes back to the first page when a filter changes", async () => {
      const user = await renderOnPage2();
      await pick(user, "Filter by status", "Open");

      await waitFor(() => expect(lastParams()).toMatchObject({ status: "open", page: 1 }));
    });

    it("goes back to the first page when the search changes", async () => {
      const user = await renderOnPage2();
      await user.type(screen.getByRole("searchbox", { name: "Search tickets" }), "ticket");

      await waitFor(() => expect(lastParams()).toMatchObject({ search: "ticket", page: 1 }));
      // Page 2 is never requested with the new search.
      const searchPages = mockedAxios.get.mock.calls
        .map(([, config]) => config?.params as TicketListQuery)
        .filter((params) => params.search)
        .map((params) => params.page);
      expect(searchPages).toEqual([1]);
    });
  });
});
