import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, it, expect, vi, beforeEach } from "vitest";
import axios from "axios";
import { renderWithQuery } from "@/test/render";
import DeleteUserDialog from "./DeleteUserDialog";

vi.mock("axios");
const mockedAxios = vi.mocked(axios, { deep: true });

const bob = { id: "2", name: "Bob Agent" };

function renderDialog() {
  const onOpenChange = vi.fn();
  renderWithQuery(<DeleteUserDialog user={bob} open onOpenChange={onOpenChange} />);
  return { onOpenChange, user: userEvent.setup() };
}

beforeEach(() => {
  vi.resetAllMocks();
  mockedAxios.isAxiosError.mockImplementation(
    (e) => !!(e as { isAxiosError?: boolean })?.isAxiosError,
  );
});

describe("DeleteUserDialog", () => {
  it("asks to confirm deleting the named user", () => {
    renderDialog();

    expect(screen.getByRole("alertdialog", { name: "Delete User" })).toBeInTheDocument();
    expect(screen.getByText(/Are you sure you want to delete Bob Agent\?/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete" })).toBeInTheDocument();
  });

  it("warns that the user's tickets will be unassigned", () => {
    renderDialog();

    expect(screen.getByText(/their tickets will be unassigned/)).toBeInTheDocument();
  });

  it("renders nothing when closed", () => {
    renderWithQuery(<DeleteUserDialog user={bob} open={false} onOpenChange={vi.fn()} />);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("closes without deleting when Cancel is clicked", async () => {
    const { user, onOpenChange } = renderDialog();
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(mockedAxios.delete).not.toHaveBeenCalled();
  });

  it("closes without deleting when Escape is pressed", async () => {
    const { user, onOpenChange } = renderDialog();
    await user.keyboard("{Escape}");

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(mockedAxios.delete).not.toHaveBeenCalled();
  });

  it("deletes the user and closes when Delete is clicked", async () => {
    mockedAxios.delete.mockResolvedValue({ status: 204 });
    const { user, onOpenChange } = renderDialog();
    await user.click(screen.getByRole("button", { name: "Delete" }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(mockedAxios.delete).toHaveBeenCalledTimes(1);
    expect(mockedAxios.delete).toHaveBeenCalledWith("/api/users/2");
  });

  it("refreshes the users list before closing", async () => {
    mockedAxios.delete.mockResolvedValue({ status: 204 });
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    const onOpenChange = vi.fn(() => {
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ["users"] });
    });
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={queryClient}>
        <DeleteUserDialog user={bob} open onOpenChange={onOpenChange} />
      </QueryClientProvider>,
    );
    await user.click(screen.getByRole("button", { name: "Delete" }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("disables both buttons and shows progress while deleting", async () => {
    mockedAxios.delete.mockReturnValue(new Promise(() => {}));
    const { user, onOpenChange } = renderDialog();
    await user.click(screen.getByRole("button", { name: "Delete" }));

    expect(await screen.findByRole("button", { name: "Deleting..." })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();

    // Escape is ignored while the request is in flight.
    await user.keyboard("{Escape}");
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("shows the server's error and stays open when deleting fails", async () => {
    mockedAxios.delete.mockRejectedValue({
      isAxiosError: true,
      response: { status: 403, data: { error: "Admin users cannot be deleted" } },
    });
    const { user, onOpenChange } = renderDialog();
    await user.click(screen.getByRole("button", { name: "Delete" }));

    expect(await screen.findByText("Admin users cannot be deleted")).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Delete" })).toBeEnabled();
  });

  it("falls back to a generic message when the error has no message", async () => {
    mockedAxios.delete.mockRejectedValue(new Error("Network Error"));
    const { user } = renderDialog();
    await user.click(screen.getByRole("button", { name: "Delete" }));

    expect(await screen.findByText("Failed to delete user")).toBeInTheDocument();
  });
});
