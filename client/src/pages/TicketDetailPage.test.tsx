import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import axios from "axios";
import { renderWithQuery } from "@/test/render";
import { formatDateTime } from "@/lib/format";
import TicketDetailPage, { type Agent, type TicketDetail } from "./TicketDetailPage";

vi.mock("axios");
const mockedAxios = vi.mocked(axios, { deep: true });

// The reply form's avatar is the signed-in agent's.
vi.mock("@/lib/auth-client", () => ({
  useSession: () => ({ data: { user: { name: "Jane Doe" } } }),
}));

const ticket: TicketDetail = {
  id: 7,
  subject: "Cannot log in to my account",
  body: "Hi,\n\nI keep getting an error when I sign in.",
  bodyHtml: null,
  status: "open",
  category: "technical_question",
  senderName: "Alice Smith",
  senderEmail: "alice@example.com",
  assignedTo: null,
  createdAt: "2025-03-01T10:00:00.000Z",
  updatedAt: "2025-03-02T11:30:00.000Z",
};

const agents: Agent[] = [
  { id: "u1", name: "Agent Smith" },
  { id: "u2", name: "Jane Doe" },
];

// Answers the page's requests: the ticket, its replies and the agents to
// assign it to.
function mockApi(data: TicketDetail = ticket, replies: unknown[] = []) {
  mockedAxios.get.mockImplementation(async (url: string) => {
    if (url === "/api/agents") return { data: { agents } };
    if (url.endsWith("/replies")) return { data: { replies } };
    return { data };
  });
}

const assigneeSelect = () => screen.getByRole("combobox", { name: "Assigned to" });
const statusSelect = () => screen.getByRole("combobox", { name: "Status" });
const categorySelect = () => screen.getByRole("combobox", { name: "Category" });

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
    mockApi();
    renderPage("7");

    await screen.findByRole("heading", { name: ticket.subject });
    expect(mockedAxios.get).toHaveBeenCalledWith("/api/tickets/7");
  });

  it("shows the ticket's replies and a form to reply", async () => {
    mockApi();
    renderPage("7");

    expect(await screen.findByRole("heading", { name: "Replies" })).toBeInTheDocument();
    expect(await screen.findByText("No replies yet")).toBeInTheDocument();
    expect(mockedAxios.get).toHaveBeenCalledWith("/api/tickets/7/replies");
    expect(screen.getByRole("textbox", { name: "Reply to Alice Smith" })).toBeInTheDocument();
  });

  it("shows a Summarize with AI button for the ticket", async () => {
    mockApi();
    renderPage("7");

    expect(await screen.findByRole("button", { name: "Summarize with AI" })).toBeInTheDocument();
  });

  it("shows a loading skeleton while the ticket loads", () => {
    mockedAxios.get.mockReturnValue(new Promise(() => {}));
    renderPage();

    expect(screen.getByLabelText("Loading ticket")).toBeInTheDocument();
  });

  it("shows the ticket's details", async () => {
    mockApi();
    renderPage();

    await screen.findByRole("heading", { name: ticket.subject });
    expect(statusSelect()).toHaveTextContent("Open");
    expect(categorySelect()).toHaveTextContent("Technical question");
    expect(screen.getByText("Ticket #7")).toBeInTheDocument();
    expect(screen.getByText(/^Opened/)).toHaveTextContent(
      `Opened ${formatDateTime(ticket.createdAt)}`,
    );
    expect(assigneeSelect()).toHaveTextContent("Unassigned");
    expect(screen.getByText(formatDateTime(ticket.updatedAt))).toBeInTheDocument();
  });

  it("shows the status and category as badges in the header", async () => {
    mockApi({ ...ticket, status: "resolved", category: "refund_request" });
    renderPage();

    await screen.findByRole("heading", { name: ticket.subject });
    const header = screen.getByText("Ticket #7").parentElement!;
    expect(within(header).getByText("Resolved")).toBeInTheDocument();
    expect(within(header).getByText("Refund request")).toBeInTheDocument();
  });

  it("leaves the category badge out for an uncategorised ticket", async () => {
    mockApi({ ...ticket, category: null });
    renderPage();

    await screen.findByRole("heading", { name: ticket.subject });
    const header = screen.getByText("Ticket #7").parentElement!;
    expect(within(header).getByText("Open")).toBeInTheDocument();
    expect(within(header).queryByText("None")).not.toBeInTheDocument();
  });

  it("shows how many replies the ticket has", async () => {
    const reply = {
      id: 1,
      body: "Try again",
      bodyHtml: null,
      senderType: "agent",
      user: { id: "u2", name: "Jane Doe" },
      createdAt: "2025-03-01T11:00:00.000Z",
    };
    mockApi(ticket, [reply, { ...reply, id: 2 }]);
    renderPage();

    expect(await screen.findByText("2 replies")).toBeInTheDocument();
  });

  it("shows the customer's name and a link to email them", async () => {
    mockApi();
    renderPage();

    const card = await screen.findByRole("region", { name: "Customer" });
    expect(within(card).getByText("Alice Smith")).toBeInTheDocument();
    expect(within(card).getByText("AS")).toBeInTheDocument();
    expect(within(card).getByRole("link", { name: "alice@example.com" })).toHaveAttribute(
      "href",
      "mailto:alice@example.com",
    );
  });

  it("puts the signed-in agent's avatar next to the reply form", async () => {
    mockApi();
    renderPage();

    await screen.findByRole("textbox", { name: "Reply to Alice Smith" });
    expect(screen.getByText("JD")).toBeInTheDocument();
  });

  it("keeps the message's line breaks", async () => {
    mockApi();
    renderPage();

    const body = await screen.findByText(/I keep getting an error/);
    expect(body.textContent).toBe(ticket.body);
    expect(body).toHaveClass("whitespace-pre-wrap");
  });

  it("shows the assigned agent and None for a missing category", async () => {
    mockApi({ ...ticket, category: null, assignedTo: { id: "u1", name: "Agent Smith" } });
    renderPage();

    await waitFor(() => expect(assigneeSelect()).toHaveTextContent("Agent Smith"));
    expect(categorySelect()).toHaveTextContent("None");
  });

  it("shows the email's HTML with scripts and event handlers removed", async () => {
    mockApi({
      ...ticket,
      bodyHtml: '<p>Hi, <em>please</em> help</p><img src="x" onerror="alert(1)"><script>alert(2)</script>',
    });
    const { container } = renderPage();

    expect(await screen.findByText("please")).toContainHTML("<em>please</em>");
    expect(container.querySelector("img")).not.toHaveAttribute("onerror");
    expect(container.querySelector("script")).toBeNull();
    expect(screen.queryByText(/I keep getting an error/)).not.toBeInTheDocument();
  });

  it("shows the plain-text body as text, never as HTML", async () => {
    mockApi({ ...ticket, body: "<img src=x onerror=alert(1)>" });
    const { container } = renderPage();

    await screen.findByText("<img src=x onerror=alert(1)>");
    expect(container.querySelector("img")).toBeNull();
  });

  it("links back to the ticket list", async () => {
    mockApi();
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

  describe("assigning", () => {
    it("lists Unassigned and every agent", async () => {
      mockApi();
      renderPage();
      const user = userEvent.setup();

      await screen.findByRole("heading", { name: ticket.subject });
      await waitFor(() => expect(mockedAxios.get).toHaveBeenCalledWith("/api/agents"));
      await user.click(assigneeSelect());

      const options = await screen.findAllByRole("option");
      expect(options.map((o) => o.textContent)).toEqual([
        "Unassigned",
        "Agent Smith",
        "Jane Doe",
      ]);
    });

    it("shows the AI as the assignee of a ticket it resolved, though it isn't an agent", async () => {
      mockApi({ ...ticket, status: "resolved", assignedTo: { id: "ai-agent", name: "AI" } });
      renderPage();
      const user = userEvent.setup();

      await waitFor(() => expect(assigneeSelect()).toHaveTextContent("AI"));
      await user.click(assigneeSelect());

      const options = await screen.findAllByRole("option");
      expect(options.map((o) => o.textContent)).toEqual([
        "Unassigned",
        "Agent Smith",
        "Jane Doe",
        "AI",
      ]);
    });

    it("assigns the ticket to the chosen agent", async () => {
      mockApi();
      mockedAxios.patch.mockResolvedValue({
        data: { ...ticket, assignedTo: { id: "u2", name: "Jane Doe" } },
      });
      renderPage();
      const user = userEvent.setup();

      await screen.findByRole("heading", { name: ticket.subject });
      await user.click(assigneeSelect());
      await user.click(await screen.findByRole("option", { name: "Jane Doe" }));

      expect(mockedAxios.patch).toHaveBeenCalledWith("/api/tickets/7", { assignedToId: "u2" });
      await waitFor(() => expect(assigneeSelect()).toHaveTextContent("Jane Doe"));
    });

    it("unassigns the ticket", async () => {
      mockApi({ ...ticket, assignedTo: { id: "u1", name: "Agent Smith" } });
      mockedAxios.patch.mockResolvedValue({ data: { ...ticket, assignedTo: null } });
      renderPage();
      const user = userEvent.setup();

      await waitFor(() => expect(assigneeSelect()).toHaveTextContent("Agent Smith"));
      await user.click(assigneeSelect());
      await user.click(await screen.findByRole("option", { name: "Unassigned" }));

      expect(mockedAxios.patch).toHaveBeenCalledWith("/api/tickets/7", { assignedToId: null });
      await waitFor(() => expect(assigneeSelect()).toHaveTextContent("Unassigned"));
    });

    it("shows the server's error when assigning fails", async () => {
      mockApi();
      mockedAxios.patch.mockRejectedValue({
        isAxiosError: true,
        response: { status: 400, data: { error: "Invalid agent" } },
      });
      renderPage();
      const user = userEvent.setup();

      await screen.findByRole("heading", { name: ticket.subject });
      await user.click(assigneeSelect());
      await user.click(await screen.findByRole("option", { name: "Jane Doe" }));

      expect(await screen.findByRole("alert")).toHaveTextContent("Invalid agent");
      expect(assigneeSelect()).toHaveTextContent("Unassigned");
    });
  });

  // Opens the labelled dropdown and picks an option.
  async function choose(select: () => HTMLElement, option: string) {
    const user = userEvent.setup();
    await screen.findByRole("heading", { name: ticket.subject });
    await user.click(select());
    await user.click(await screen.findByRole("option", { name: option }));
  }

  describe("updating status", () => {
    it("lists every status", async () => {
      mockApi();
      renderPage();
      const user = userEvent.setup();

      await screen.findByRole("heading", { name: ticket.subject });
      await user.click(statusSelect());

      const options = await screen.findAllByRole("option");
      expect(options.map((o) => o.textContent)).toEqual(["Open", "Resolved", "Closed"]);
    });

    it("sends only the new status and shows it", async () => {
      mockApi();
      mockedAxios.patch.mockResolvedValue({ data: { ...ticket, status: "resolved" } });
      renderPage();

      await choose(statusSelect, "Resolved");

      expect(mockedAxios.patch).toHaveBeenCalledWith("/api/tickets/7", { status: "resolved" });
      await waitFor(() => expect(statusSelect()).toHaveTextContent("Resolved"));
    });
  });

  describe("updating category", () => {
    it("lists None and every category", async () => {
      mockApi();
      renderPage();
      const user = userEvent.setup();

      await screen.findByRole("heading", { name: ticket.subject });
      await user.click(categorySelect());

      const options = await screen.findAllByRole("option");
      expect(options.map((o) => o.textContent)).toEqual([
        "None",
        "General question",
        "Technical question",
        "Refund request",
      ]);
    });

    it("sends only the new category and shows it", async () => {
      mockApi();
      mockedAxios.patch.mockResolvedValue({ data: { ...ticket, category: "refund_request" } });
      renderPage();

      await choose(categorySelect, "Refund request");

      expect(mockedAxios.patch).toHaveBeenCalledWith("/api/tickets/7", {
        category: "refund_request",
      });
      await waitFor(() => expect(categorySelect()).toHaveTextContent("Refund request"));
    });

    it("clears the category with None", async () => {
      mockApi();
      mockedAxios.patch.mockResolvedValue({ data: { ...ticket, category: null } });
      renderPage();

      await choose(categorySelect, "None");

      expect(mockedAxios.patch).toHaveBeenCalledWith("/api/tickets/7", { category: null });
      await waitFor(() => expect(categorySelect()).toHaveTextContent("None"));
    });
  });

  describe("saving changes", () => {
    it("disables every dropdown so changes can't overlap", async () => {
      mockApi();
      mockedAxios.patch.mockReturnValue(new Promise(() => {}));
      renderPage();

      await choose(statusSelect, "Closed");

      await waitFor(() => expect(statusSelect()).toBeDisabled());
      expect(categorySelect()).toBeDisabled();
      expect(assigneeSelect()).toBeDisabled();
    });

    it("falls back to a generic message when the error has no message", async () => {
      mockApi();
      mockedAxios.patch.mockRejectedValue(new Error("Network Error"));
      renderPage();

      await choose(statusSelect, "Closed");

      expect(await screen.findByRole("alert")).toHaveTextContent("Failed to update ticket");
      expect(statusSelect()).toHaveTextContent("Open");
    });
  });
});
