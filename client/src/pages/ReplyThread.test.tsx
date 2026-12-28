import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import axios from "axios";
import type { Reply } from "core/schemas/replies.ts";
import { renderWithQuery } from "@/test/render";
import { formatDateTime } from "@/lib/format";
import ReplyThread from "./ReplyThread";

vi.mock("axios");
const mockedAxios = vi.mocked(axios, { deep: true });

const agentReply: Reply = {
  id: 1,
  body: "Have you tried resetting your password?",
  bodyHtml: null,
  senderType: "agent",
  user: { id: "u2", name: "Jane Doe" },
  createdAt: "2025-03-01T11:00:00.000Z",
};

const customerReply: Reply = {
  id: 2,
  body: "Yes,\nstill no luck.",
  bodyHtml: null,
  senderType: "customer",
  user: null,
  createdAt: "2025-03-01T12:00:00.000Z",
};

const mockReplies = (replies: Reply[]) => mockedAxios.get.mockResolvedValue({ data: { replies } });

const renderThread = () =>
  renderWithQuery(<ReplyThread ticketId={7} senderName="Alice Smith" />);

beforeEach(() => {
  vi.resetAllMocks();
});

describe("ReplyThread", () => {
  it("fetches the ticket's replies", async () => {
    mockReplies([]);
    renderThread();

    await screen.findByText("No replies yet");
    expect(mockedAxios.get).toHaveBeenCalledWith("/api/tickets/7/replies");
  });

  it("shows a skeleton while the replies load", () => {
    mockedAxios.get.mockReturnValue(new Promise(() => {}));
    renderThread();

    expect(screen.getByLabelText("Loading replies")).toBeInTheDocument();
  });

  it("shows an error when the replies fail to load", async () => {
    mockedAxios.get.mockRejectedValue(new Error("Network Error"));
    renderThread();

    expect(await screen.findByText("Failed to load replies")).toBeInTheDocument();
  });

  it("shows the replies in the order the server returns them", async () => {
    mockReplies([agentReply, customerReply]);
    renderThread();

    const items = within(await screen.findByRole("list", { name: "Replies" })).getAllByRole(
      "listitem",
    );
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent(agentReply.body);
    expect(items[1]).toHaveTextContent("still no luck.");
  });

  it("names agent replies after the agent", async () => {
    mockReplies([agentReply]);
    renderThread();

    const item = await screen.findByRole("listitem");
    expect(item).toHaveTextContent("Jane Doe");
    expect(within(item).getByText("Agent")).toBeInTheDocument();
    expect(within(item).getByText(formatDateTime(agentReply.createdAt))).toBeInTheDocument();
  });

  it("names customer replies after the ticket's sender", async () => {
    mockReplies([customerReply]);
    renderThread();

    const item = await screen.findByRole("listitem");
    expect(within(item).getByText("Alice Smith")).toBeInTheDocument();
    expect(within(item).getByText("Customer")).toBeInTheDocument();
    expect(within(item).getByText(formatDateTime(customerReply.createdAt))).toBeInTheDocument();
  });

  it("falls back to 'Agent' when the agent's account is gone", async () => {
    mockReplies([{ ...agentReply, user: null }]);
    renderThread();

    await screen.findByText(agentReply.body);
    // Once as the name, once as the badge.
    expect(screen.getAllByText("Agent")).toHaveLength(2);
  });

  it("keeps the reply's line breaks", async () => {
    mockReplies([customerReply]);
    renderThread();

    const body = await screen.findByText(/still no luck/);
    expect(body.textContent).toBe("Yes,\nstill no luck.");
    expect(body).toHaveClass("whitespace-pre-wrap");
  });

  it("shows a reply's email HTML with scripts and event handlers removed", async () => {
    mockReplies([
      {
        ...customerReply,
        bodyHtml: '<p>Still <strong>broken</strong></p><img src="x" onerror="alert(1)"><script>alert(2)</script>',
      },
    ]);
    const { container } = renderThread();

    expect(await screen.findByText("broken")).toContainHTML("<strong>broken</strong>");
    expect(container.querySelector("img")).not.toHaveAttribute("onerror");
    expect(container.querySelector("script")).toBeNull();
    expect(screen.queryByText(/still no luck/)).not.toBeInTheDocument();
  });

  describe("long threads", () => {
    const thread = (count: number): Reply[] =>
      Array.from({ length: count }, (_, i) => ({ ...agentReply, id: i + 1, body: `Reply ${i + 1}` }));

    const shownBodies = async () =>
      within(await screen.findByRole("list", { name: "Replies" }))
        .getAllByRole("listitem")
        .map((item) => within(item).getByText(/^Reply \d+$/).textContent);

    it("shows only the latest three replies of a long thread", async () => {
      mockReplies(thread(6));
      renderThread();

      expect(await shownBodies()).toEqual(["Reply 4", "Reply 5", "Reply 6"]);
      expect(screen.getByRole("button", { name: "Show 3 earlier replies" })).toBeInTheDocument();
    });

    it("shows every reply once the earlier ones are expanded", async () => {
      mockReplies(thread(6));
      const user = userEvent.setup();
      renderThread();

      await user.click(await screen.findByRole("button", { name: "Show 3 earlier replies" }));

      expect(await shownBodies()).toEqual([
        "Reply 1", "Reply 2", "Reply 3", "Reply 4", "Reply 5", "Reply 6",
      ]);
      expect(screen.queryByRole("button", { name: /earlier replies/ })).not.toBeInTheDocument();
    });

    it("doesn't collapse a thread to hide just one reply", async () => {
      mockReplies(thread(4));
      renderThread();

      expect(await shownBodies()).toHaveLength(4);
      expect(screen.queryByRole("button", { name: /earlier replies/ })).not.toBeInTheDocument();
    });
  });

  describe("long replies", () => {
    // jsdom doesn't lay anything out, so fake the measurement: the clamped
    // body's full height (scrollHeight) against the height it's given.
    function mockBodyHeight(scrollHeight: number, clientHeight = 160) {
      vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(scrollHeight);
      vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(clientHeight);
    }

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("cuts a reply short until 'Show more' is clicked, when it overflows", async () => {
      mockBodyHeight(400);
      mockReplies([customerReply]);
      const user = userEvent.setup();
      renderThread();

      const body = await screen.findByText(/still no luck/);
      expect(body).toHaveClass("line-clamp-8");

      const toggle = screen.getByRole("button", { name: "Show more" });
      expect(toggle).toHaveAttribute("aria-expanded", "false");
      await user.click(toggle);

      expect(body).not.toHaveClass("line-clamp-8");
      await user.click(screen.getByRole("button", { name: "Show less" }));
      expect(body).toHaveClass("line-clamp-8");
    });

    it("has no toggle when the reply fits in 8 lines, however long it is", async () => {
      mockBodyHeight(160);
      mockReplies([{ ...customerReply, body: "word ".repeat(200) }]);
      renderThread();

      await screen.findByText(/word/);
      expect(screen.queryByRole("button", { name: "Show more" })).not.toBeInTheDocument();
    });
  });
});
