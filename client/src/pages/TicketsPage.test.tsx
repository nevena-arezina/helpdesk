import { screen } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import axios from "axios";
import { renderWithQuery } from "@/test/render";
import TicketsPage from "./TicketsPage";

vi.mock("axios");
const mockedAxios = vi.mocked(axios, { deep: true });

beforeEach(() => {
  vi.resetAllMocks();
});

describe("TicketsPage", () => {
  it("shows the page heading and the tickets table", async () => {
    mockedAxios.get.mockResolvedValue({ data: { tickets: [] } });
    renderWithQuery(<TicketsPage />);

    expect(screen.getByRole("heading", { level: 1, name: "Tickets" })).toBeInTheDocument();
    expect(await screen.findByText("No tickets yet")).toBeInTheDocument();
  });
});
