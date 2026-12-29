import { afterEach, beforeEach, describe, expect, it, mock, spyOn } from "bun:test";
import { db } from "../test/setup";

// The model call has its own tests in ai.test.ts.
const ai = { classifyTicket: mock<(...args: any[]) => Promise<string>>() };
mock.module("./ai", () => ai);

const { classifyTicketInBackground } = await import("./classify-ticket");

const ticket = { id: 8, subject: "Charged twice", body: "Please refund the second charge." };

// The work runs after classifyTicketInBackground returns: let it finish.
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

let consoleError: ReturnType<typeof spyOn>;
beforeEach(() => {
  ai.classifyTicket.mockReset();
  consoleError = spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => consoleError.mockRestore());

describe("classifyTicketInBackground", () => {
  it("saves the category the model picks", async () => {
    ai.classifyTicket.mockResolvedValue("refund_request");

    classifyTicketInBackground(ticket);
    await settle();

    expect(ai.classifyTicket).toHaveBeenCalledWith({
      subject: "Charged twice",
      body: "Please refund the second charge.",
    });
    expect(db.ticket.update).toHaveBeenCalledWith({
      where: { id: 8 },
      data: { category: "refund_request" },
    });
  });

  it("returns before the model answers", () => {
    ai.classifyTicket.mockReturnValue(new Promise(() => {}));

    expect(classifyTicketInBackground(ticket)).toBeUndefined();
    expect(db.ticket.update).not.toHaveBeenCalled();
  });

  it("logs a failed classification and leaves the ticket uncategorized", async () => {
    const error = new Error("credit balance is too low");
    ai.classifyTicket.mockRejectedValue(error);

    classifyTicketInBackground(ticket);
    await settle();

    expect(db.ticket.update).not.toHaveBeenCalled();
    expect(consoleError).toHaveBeenCalledWith("Failed to classify ticket 8:", error);
  });

  it("logs a failed save", async () => {
    const error = new Error("connection lost");
    ai.classifyTicket.mockResolvedValue("general_question");
    db.ticket.update.mockRejectedValue(error);

    classifyTicketInBackground(ticket);
    await settle();

    expect(consoleError).toHaveBeenCalledWith("Failed to classify ticket 8:", error);
  });
});
