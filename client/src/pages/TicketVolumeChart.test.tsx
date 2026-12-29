import { screen, within } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import axios from "axios";
import type { DailyTicketVolume } from "core/schemas/tickets.ts";
import { renderWithQuery } from "@/test/render";
import TicketVolumeChart from "./TicketVolumeChart";

vi.mock("axios");
const mockedAxios = vi.mocked(axios, { deep: true });

const volume: DailyTicketVolume = {
  data: [
    { date: "2026-12-27", tickets: 6 },
    { date: "2026-12-28", tickets: 0 },
    { date: "2026-12-29", tickets: 5 },
  ],
};

beforeEach(() => {
  vi.resetAllMocks();
  mockedAxios.isAxiosError.mockImplementation(
    (e) => !!(e as { isAxiosError?: boolean })?.isAxiosError,
  );
});

describe("TicketVolumeChart", () => {
  it("lists the tickets per day from the server, quiet days included", async () => {
    mockedAxios.get.mockResolvedValue({ data: volume });
    renderWithQuery(<TicketVolumeChart />);

    expect(screen.getByText("Tickets per day")).toBeInTheDocument();
    const table = await screen.findByRole("table", { name: "Tickets per day, last 30 days" });
    expect(mockedAxios.get).toHaveBeenCalledWith("/api/tickets/stats/daily-volume");

    expect(screen.getByText("11 tickets in the last 30 days")).toBeInTheDocument();
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows.map((row) => row.textContent)).toEqual([
      "Dec 27, 20266",
      "Dec 28, 20260",
      "Dec 29, 20265",
    ]);
  });

  it("shows a skeleton while the data loads", () => {
    mockedAxios.get.mockReturnValue(new Promise(() => {}));
    const { container } = renderWithQuery(<TicketVolumeChart />);

    expect(container.querySelector("[data-slot=skeleton]")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("shows the server's error when the data fails to load", async () => {
    mockedAxios.get.mockRejectedValue({
      isAxiosError: true,
      response: { data: { error: "Database unavailable" } },
    });
    renderWithQuery(<TicketVolumeChart />);

    expect(await screen.findByText("Database unavailable")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});
