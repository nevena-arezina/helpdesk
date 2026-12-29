import { screen } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import axios from "axios";
import type { TicketStats } from "core/schemas/tickets.ts";
import { renderWithQuery } from "@/test/render";
import HomePage from "./HomePage";

vi.mock("axios");
const mockedAxios = vi.mocked(axios, { deep: true });

const stats: TicketStats = {
  totalTickets: 1284,
  openTickets: 18,
  resolvedByAI: 45,
  aiResolutionRate: 62.5,
  avgResolutionTime: 2 * 86400 + 3 * 3600,
};

// A stat's value, found by its title.
const cardValue = (title: string) =>
  screen.getByText(title).closest("[data-slot=stat]")?.querySelector("[data-slot=stat-value]")
    ?.textContent;

// Answers the stats request with data. The chart's request is covered in
// TicketVolumeChart.test.tsx: here it gets an empty month.
function mockStats(data: TicketStats) {
  mockedAxios.get.mockImplementation(async (url: string) =>
    url === "/api/tickets/stats" ? { data } : { data: { data: [] } },
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  mockedAxios.isAxiosError.mockImplementation(
    (e) => !!(e as { isAxiosError?: boolean })?.isAxiosError,
  );
});

describe("HomePage", () => {
  it("shows the ticket stats from the server", async () => {
    mockStats(stats);
    renderWithQuery(<HomePage />);

    expect(screen.getByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
    expect(await screen.findByText("1,284")).toBeInTheDocument();
    expect(mockedAxios.get).toHaveBeenCalledWith("/api/tickets/stats");
    expect(cardValue("Total tickets")).toBe("1,284");
    expect(cardValue("Open tickets")).toBe("18");
    expect(cardValue("Resolved by AI")).toBe("45");
    expect(cardValue("AI resolution rate")).toBe("62.5%");
    expect(cardValue("Avg. resolution time")).toBe("2d 3h");
  });

  it("says what each number counts", async () => {
    mockStats(stats);
    renderWithQuery(<HomePage />);

    expect(await screen.findByText("1,284")).toBeInTheDocument();
    expect(screen.getByText("Waiting for an agent")).toBeInTheDocument();
    expect(screen.getByText("Of all resolved tickets")).toBeInTheDocument();
  });

  it("shows N/A for the resolution time when nothing has been resolved", async () => {
    mockStats({ ...stats, resolvedByAI: 0, aiResolutionRate: 0, avgResolutionTime: 0 });
    renderWithQuery(<HomePage />);

    expect(await screen.findByText("N/A")).toBeInTheDocument();
    expect(cardValue("AI resolution rate")).toBe("0%");
  });

  it("shows skeletons while the stats load", () => {
    mockedAxios.get.mockReturnValue(new Promise(() => {}));
    const { container } = renderWithQuery(<HomePage />);

    expect(screen.getByText("Total tickets")).toBeInTheDocument();
    // One per stat, and one for the chart.
    expect(container.querySelectorAll("[data-slot=skeleton]")).toHaveLength(6);
  });

  it("shows the server's error when the stats fail to load, and still shows the chart", async () => {
    mockedAxios.get.mockImplementation(async (url: string) => {
      if (url === "/api/tickets/stats") {
        throw { isAxiosError: true, response: { data: { error: "Database unavailable" } } };
      }
      return { data: { data: [] } };
    });
    renderWithQuery(<HomePage />);

    expect(await screen.findByText("Database unavailable")).toBeInTheDocument();
    expect(screen.queryByText("Total tickets")).not.toBeInTheDocument();
    expect(screen.getByText("Tickets per day")).toBeInTheDocument();
  });
});
