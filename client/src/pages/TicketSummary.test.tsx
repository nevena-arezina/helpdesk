import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import axios from "axios";
import { renderWithQuery } from "@/test/render";
import TicketSummary from "./TicketSummary";

vi.mock("axios");
const mockedAxios = vi.mocked(axios, { deep: true });

const summarizeButton = () => screen.getByRole("button", { name: "Summarize with AI" });
const regenerateButton = () => screen.getByRole("button", { name: "Regenerate summary" });

function renderSummary() {
  const user = userEvent.setup();
  renderWithQuery(<TicketSummary ticketId={7} />);
  return user;
}

beforeEach(() => {
  vi.resetAllMocks();
  mockedAxios.isAxiosError.mockImplementation(
    (e) => !!(e as { isAxiosError?: boolean })?.isAxiosError,
  );
});

describe("TicketSummary", () => {
  it("shows only a Summarize with AI button until it is clicked", () => {
    renderSummary();

    expect(summarizeButton()).toBeEnabled();
    expect(screen.queryByText("AI Summary")).not.toBeInTheDocument();
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });

  it("asks the server for a summary of the ticket and shows it in a card", async () => {
    mockedAxios.post.mockResolvedValue({ data: { summary: "Alice can't log in." } });
    const user = renderSummary();

    await user.click(summarizeButton());

    expect(await screen.findByText("Alice can't log in.")).toBeInTheDocument();
    expect(screen.getByText("AI Summary")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Summarize with AI" })).not.toBeInTheDocument();
    expect(mockedAxios.post).toHaveBeenCalledWith("/api/tickets/7/summary");
  });

  it("generates a new summary when regenerated", async () => {
    mockedAxios.post
      .mockResolvedValueOnce({ data: { summary: "First summary" } })
      .mockResolvedValueOnce({ data: { summary: "Second summary" } });
    const user = renderSummary();

    await user.click(summarizeButton());
    await screen.findByText("First summary");
    await user.click(regenerateButton());

    expect(await screen.findByText("Second summary")).toBeInTheDocument();
    expect(screen.queryByText("First summary")).not.toBeInTheDocument();
    expect(mockedAxios.post).toHaveBeenCalledTimes(2);
  });

  it("disables regenerating and shows a placeholder while summarizing", async () => {
    mockedAxios.post.mockReturnValue(new Promise(() => {}));
    const user = renderSummary();

    await user.click(summarizeButton());

    expect(regenerateButton()).toBeDisabled();
    expect(screen.getByLabelText("Generating summary")).toBeInTheDocument();
  });

  it("shows the server's error when summarizing fails, and lets the agent retry", async () => {
    mockedAxios.post
      .mockRejectedValueOnce({
        isAxiosError: true,
        response: { status: 502, data: { error: "Couldn't summarize the ticket. Please try again." } },
      })
      .mockResolvedValueOnce({ data: { summary: "Alice can't log in." } });
    const user = renderSummary();

    await user.click(summarizeButton());
    expect(
      await screen.findByText("Couldn't summarize the ticket. Please try again."),
    ).toBeInTheDocument();
    await user.click(regenerateButton());

    expect(await screen.findByText("Alice can't log in.")).toBeInTheDocument();
    expect(
      screen.queryByText("Couldn't summarize the ticket. Please try again."),
    ).not.toBeInTheDocument();
  });

  it("shows a generic error when the request fails without one", async () => {
    mockedAxios.post.mockRejectedValue(new Error("Network Error"));
    const user = renderSummary();

    await user.click(summarizeButton());

    expect(await screen.findByText("Failed to summarize ticket")).toBeInTheDocument();
  });
});
