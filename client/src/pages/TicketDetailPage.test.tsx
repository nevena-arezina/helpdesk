import { screen } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import axios from "axios";
import { renderWithQuery } from "@/test/render";
import TicketDetailPage, { formatDateTime, type TicketDetail } from "./TicketDetailPage";

vi.mock("axios");
const mockedAxios = vi.mocked(axios, { deep: true });

const ticket: TicketDetail = {
  id: 7,
  subject: "Cannot log in to my account",
  body: "Hi,\n\nI keep getting an error when I sign in.",
  status: "open",
  category: "technical_question",
  senderName: "Alice Smith",
  senderEmail: "alice@example.com",
  assignedTo: null,
  createdAt: "2025-03-01T10:00:00.000Z",
  updatedAt: "2025-03-02T11:30:00.000Z",
};

const renderPage = (id = "7") =>
  renderWithQuery(<TicketDetailPage />, {
    route: { path: "/tickets/:id", url: `/tickets/${id}` },
  });

const httpError = (status: number) => ({ isAxiosError: true, response: { status } });

beforeEach(() => {
  vi.resetAllMocks();
  mockedAxios.isAxiosError.mockImplementation(
    (e) => !!(e as { isAxiosError?: boolean })?.isAxiosError,
  );
});

describe("TicketDetailPage", () => {
  it("fetches the ticket from the id in the URL", async () => {
    mockedAxios.get.mockResolvedValue({ data: ticket });
    renderPage("7");

    await screen.findByRole("heading", { name: ticket.subject });
    expect(mockedAxios.get).toHaveBeenCalledWith("/api/tickets/7");
  });

  it("shows a loading skeleton while the ticket loads", () => {
    mockedAxios.get.mockReturnValue(new Promise(() => {}));
    renderPage();

    expect(screen.getByLabelText("Loading ticket")).toBeInTheDocument();
  });

  it("shows the ticket's details", async () => {
    mockedAxios.get.mockResolvedValue({ data: ticket });
    renderPage();

    await screen.findByRole("heading", { name: ticket.subject });
    expect(screen.getByText("open")).toBeInTheDocument();
    expect(screen.getByText("technical question")).toBeInTheDocument();
    expect(screen.getByText("Alice Smith (alice@example.com)")).toBeInTheDocument();
    expect(screen.getByText("Unassigned")).toBeInTheDocument();
    expect(screen.getByText(formatDateTime(ticket.createdAt))).toBeInTheDocument();
    expect(screen.getByText(formatDateTime(ticket.updatedAt))).toBeInTheDocument();
  });

  it("keeps the message's line breaks", async () => {
    mockedAxios.get.mockResolvedValue({ data: ticket });
    renderPage();

    const body = await screen.findByText(/I keep getting an error/);
    expect(body.textContent).toBe(ticket.body);
    expect(body).toHaveClass("whitespace-pre-wrap");
  });

  it("shows the assigned agent and leaves out a missing category", async () => {
    mockedAxios.get.mockResolvedValue({
      data: { ...ticket, category: null, assignedTo: { id: "u1", name: "Agent Smith" } },
    });
    renderPage();

    await screen.findByText("Agent Smith");
    expect(screen.queryByText("Unassigned")).not.toBeInTheDocument();
    expect(screen.queryByText("technical question")).not.toBeInTheDocument();
  });

  it("shows the body as text, never as HTML", async () => {
    mockedAxios.get.mockResolvedValue({
      data: { ...ticket, body: "<img src=x onerror=alert(1)>" },
    });
    const { container } = renderPage();

    await screen.findByText("<img src=x onerror=alert(1)>");
    expect(container.querySelector("img")).toBeNull();
  });

  it("links back to the ticket list", async () => {
    mockedAxios.get.mockResolvedValue({ data: ticket });
    renderPage();

    expect(screen.getByRole("link", { name: "Back to tickets" })).toHaveAttribute(
      "href",
      "/tickets"
    );
  });

  it("says when the ticket doesn't exist", async () => {
    mockedAxios.get.mockRejectedValue(httpError(404));
    renderPage();

    expect(await screen.findByText("Ticket not found")).toBeInTheDocument();
  });

  it("shows a generic error when the request fails", async () => {
    mockedAxios.get.mockRejectedValue(httpError(500));
    renderPage();

    expect(await screen.findByText("Failed to load ticket")).toBeInTheDocument();
  });
});
