import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi } from "vitest";
import { hasFilters, type TicketFilters } from "@/lib/ticket-filters";
import TicketsFilters from "./TicketsFilters";

function renderFilters(filters: TicketFilters = {}) {
  const onChange = vi.fn();
  render(<TicketsFilters filters={filters} onChange={onChange} />);
  return { onChange, user: userEvent.setup() };
}

const searchBox = () => screen.getByRole("searchbox", { name: "Search tickets" });
const statusSelect = () => screen.getByRole("combobox", { name: "Filter by status" });
const categorySelect = () => screen.getByRole("combobox", { name: "Filter by category" });

describe("TicketsFilters", () => {
  it("shows all statuses and categories when nothing is filtered", () => {
    renderFilters();

    expect(searchBox()).toHaveValue("");
    expect(statusSelect()).toHaveTextContent("All statuses");
    expect(categorySelect()).toHaveTextContent("All categories");
    expect(screen.queryByRole("button", { name: "Clear filters" })).not.toBeInTheDocument();
  });

  it("shows the labels of the active filters", () => {
    renderFilters({ status: "resolved", category: "refund_request" });

    expect(statusSelect()).toHaveTextContent("Resolved");
    expect(categorySelect()).toHaveTextContent("Refund request");
  });

  it("lists every status option", async () => {
    const { user } = renderFilters();
    await user.click(statusSelect());

    const options = await screen.findAllByRole("option");
    expect(options.map((o) => o.textContent)).toEqual([
      "All statuses",
      "Open",
      "Resolved",
      "Closed",
    ]);
  });

  it("lists every category option", async () => {
    const { user } = renderFilters();
    await user.click(categorySelect());

    const options = await screen.findAllByRole("option");
    expect(options.map((o) => o.textContent)).toEqual([
      "All categories",
      "General question",
      "Technical question",
      "Refund request",
    ]);
  });

  it("filters by status, keeping the category filter", async () => {
    const { user, onChange } = renderFilters({ category: "technical_question" });
    await user.click(statusSelect());
    await user.click(await screen.findByRole("option", { name: "Open" }));

    expect(onChange).toHaveBeenCalledWith({ status: "open", category: "technical_question" });
  });

  it("filters by category, keeping the status filter", async () => {
    const { user, onChange } = renderFilters({ status: "closed" });
    await user.click(categorySelect());
    await user.click(await screen.findByRole("option", { name: "Refund request" }));

    expect(onChange).toHaveBeenCalledWith({ status: "closed", category: "refund_request" });
  });

  it("removes a filter when its 'All' option is picked", async () => {
    const { user, onChange } = renderFilters({ status: "open", category: "general_question" });
    await user.click(statusSelect());
    await user.click(await screen.findByRole("option", { name: "All statuses" }));

    expect(onChange).toHaveBeenCalledWith({ status: undefined, category: "general_question" });
  });

  it("clears every filter with the Clear filters button", async () => {
    const { user, onChange } = renderFilters({ status: "open", category: "general_question" });
    await user.click(screen.getByRole("button", { name: "Clear filters" }));

    expect(onChange).toHaveBeenCalledWith({});
  });

  it("shows the current search text", () => {
    renderFilters({ search: "refund" });
    expect(searchBox()).toHaveValue("refund");
  });

  it("passes typed text on, keeping the other filters", async () => {
    const { user, onChange } = renderFilters({ status: "open" });
    await user.type(searchBox(), "x");

    expect(onChange).toHaveBeenLastCalledWith({ status: "open", search: "x" });
  });

  it("removes the search when the box is emptied", async () => {
    const { user, onChange } = renderFilters({ search: "x", category: "refund_request" });
    await user.clear(searchBox());

    expect(onChange).toHaveBeenLastCalledWith({ search: undefined, category: "refund_request" });
  });

  it("offers Clear filters when only a search is active", () => {
    renderFilters({ search: "refund" });
    expect(screen.getByRole("button", { name: "Clear filters" })).toBeInTheDocument();
  });
});

describe("hasFilters", () => {
  it("is false with no filters or a blank search", () => {
    expect(hasFilters({})).toBe(false);
    expect(hasFilters({ search: "   " })).toBe(false);
  });

  it("is true when any filter is set", () => {
    expect(hasFilters({ status: "open" })).toBe(true);
    expect(hasFilters({ category: "refund_request" })).toBe(true);
    expect(hasFilters({ search: "refund" })).toBe(true);
  });
});
