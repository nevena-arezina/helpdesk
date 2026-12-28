import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import axios from "axios";
import type { Reply } from "core/schemas/replies.ts";
import { renderWithQuery } from "@/test/render";
import ReplyForm from "./ReplyForm";
import ReplyThread from "./ReplyThread";

vi.mock("axios");
const mockedAxios = vi.mocked(axios, { deep: true });

const newReply: Reply = {
  id: 1,
  body: "We've reset your account.",
  bodyHtml: null,
  senderType: "agent",
  user: { id: "u2", name: "Jane Doe" },
  createdAt: "2025-03-01T11:00:00.000Z",
};

const textbox = () => screen.getByRole("textbox", { name: "Reply to Alice Smith" });
const sendButton = () => screen.getByRole("button", { name: "Send Reply" });

function renderForm() {
  const user = userEvent.setup();
  renderWithQuery(<ReplyForm ticketId={7} senderName="Alice Smith" />);
  return user;
}

beforeEach(() => {
  vi.resetAllMocks();
  mockedAxios.isAxiosError.mockImplementation(
    (e) => !!(e as { isAxiosError?: boolean })?.isAxiosError,
  );
});

describe("ReplyForm", () => {
  it("posts the reply to the ticket and clears the textbox", async () => {
    mockedAxios.post.mockResolvedValue({ data: newReply });
    const user = renderForm();

    await user.type(textbox(), newReply.body);
    await user.click(sendButton());

    await waitFor(() => expect(textbox()).toHaveValue(""));
    expect(mockedAxios.post).toHaveBeenCalledWith("/api/tickets/7/replies", {
      body: newReply.body,
    });
  });

  it("adds the sent reply to the thread without refetching it", async () => {
    mockedAxios.get.mockResolvedValue({ data: { replies: [] } });
    mockedAxios.post.mockResolvedValue({ data: newReply });
    const user = userEvent.setup();
    renderWithQuery(
      <>
        <ReplyThread ticketId={7} senderName="Alice Smith" />
        <ReplyForm ticketId={7} senderName="Alice Smith" />
      </>,
    );
    await screen.findByText("No replies yet");

    await user.type(textbox(), newReply.body);
    await user.click(sendButton());

    expect(await screen.findByText(newReply.body)).toBeInTheDocument();
    expect(mockedAxios.get).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["an empty reply", ""],
    ["a reply of only whitespace", "   "],
  ])("doesn't send %s", async (_label, text) => {
    const user = renderForm();

    if (text) await user.type(textbox(), text);
    await user.click(sendButton());

    expect(await screen.findByText("Reply is required")).toBeInTheDocument();
    expect(textbox()).toHaveAttribute("aria-invalid", "true");
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });

  it("sends the reply with Ctrl+Enter", async () => {
    mockedAxios.post.mockResolvedValue({ data: newReply });
    const user = renderForm();

    await user.type(textbox(), "Hello");
    await user.keyboard("{Control>}{Enter}{/Control}");

    await waitFor(() =>
      expect(mockedAxios.post).toHaveBeenCalledWith("/api/tickets/7/replies", { body: "Hello" }),
    );
  });

  it("disables the button while the reply is sending", async () => {
    mockedAxios.post.mockReturnValue(new Promise(() => {}));
    const user = renderForm();

    await user.type(textbox(), "Hello");
    await user.click(sendButton());

    expect(await screen.findByRole("button", { name: "Sending..." })).toBeDisabled();
  });

  it("shows the server's error and keeps the text", async () => {
    mockedAxios.post.mockRejectedValue({
      isAxiosError: true,
      response: { status: 404, data: { error: "Ticket not found" } },
    });
    const user = renderForm();

    await user.type(textbox(), "Hello");
    await user.click(sendButton());

    expect(await screen.findByText("Ticket not found")).toBeInTheDocument();
    expect(textbox()).toHaveValue("Hello");
  });

  it("shows a generic error when the request fails without one", async () => {
    mockedAxios.post.mockRejectedValue(new Error("Network Error"));
    const user = renderForm();

    await user.type(textbox(), "Hello");
    await user.click(sendButton());

    expect(await screen.findByText("Failed to send reply")).toBeInTheDocument();
  });
});
