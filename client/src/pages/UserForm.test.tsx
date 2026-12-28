import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import axios from "axios";
import { renderWithQuery } from "@/test/render";
import UserForm from "./UserForm";

vi.mock("axios");
const mockedAxios = vi.mocked(axios, { deep: true });

const validInput = {
  name: "Carol Agent",
  email: "carol@example.com",
  password: "password123",
};

function renderForm() {
  const onSuccess = vi.fn();
  renderWithQuery(<UserForm onSuccess={onSuccess} />);
  return { onSuccess, user: userEvent.setup() };
}

async function fillForm(
  user: ReturnType<typeof userEvent.setup>,
  values: Partial<typeof validInput> = validInput,
) {
  if (values.name) await user.type(screen.getByLabelText("Name"), values.name);
  if (values.email) await user.type(screen.getByLabelText("Email"), values.email);
  if (values.password) await user.type(screen.getByLabelText("Password"), values.password);
}

const submit = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole("button", { name: "Create User" }));

beforeEach(() => {
  vi.resetAllMocks();
  mockedAxios.isAxiosError.mockImplementation(
    (e) => !!(e as { isAxiosError?: boolean })?.isAxiosError,
  );
});

describe("UserForm (create)", () => {
  it("renders name, email and password fields", () => {
    renderForm();
    expect(screen.getByLabelText("Name")).toHaveAttribute("type", "text");
    expect(screen.getByLabelText("Email")).toHaveAttribute("type", "email");
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
  });

  it("shows an error for every field when submitted empty, without calling the API", async () => {
    const { user, onSuccess } = renderForm();
    await submit(user);

    expect(await screen.findByText("Name must be at least 3 characters")).toBeInTheDocument();
    expect(screen.getByText("Invalid email address")).toBeInTheDocument();
    expect(screen.getByText("Password must be at least 8 characters")).toBeInTheDocument();
    expect(mockedAxios.post).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("rejects a short name, an invalid email and a short password", async () => {
    const { user } = renderForm();
    await fillForm(user, { name: "Al", email: "not-an-email", password: "short" });
    await submit(user);

    expect(await screen.findByText("Name must be at least 3 characters")).toBeInTheDocument();
    expect(screen.getByText("Invalid email address")).toBeInTheDocument();
    expect(screen.getByText("Password must be at least 8 characters")).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveAttribute("aria-invalid", "true");
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });

  it("does not count surrounding spaces toward the minimum length", async () => {
    const { user } = renderForm();
    await fillForm(user, { ...validInput, name: "  Al  " });
    await submit(user);

    expect(await screen.findByText("Name must be at least 3 characters")).toBeInTheDocument();
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });

  it("posts the user and calls onSuccess when the form is valid", async () => {
    mockedAxios.post.mockResolvedValue({ data: { user: { id: "3", ...validInput } } });
    const { user, onSuccess } = renderForm();
    await fillForm(user);
    await submit(user);

    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    expect(mockedAxios.post).toHaveBeenCalledWith("/api/users", validInput);
  });

  it("disables the button and shows progress while saving", async () => {
    mockedAxios.post.mockReturnValue(new Promise(() => {}));
    const { user } = renderForm();
    await fillForm(user);
    await submit(user);

    expect(await screen.findByRole("button", { name: "Creating..." })).toBeDisabled();
  });

  it("shows the server's error message and stays open when the request fails", async () => {
    mockedAxios.post.mockRejectedValue({
      isAxiosError: true,
      response: { status: 409, data: { error: "Email already exists" } },
    });
    const { user, onSuccess } = renderForm();
    await fillForm(user);
    await submit(user);

    expect(await screen.findByText("Email already exists")).toBeInTheDocument();
    expect(onSuccess).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Create User" })).toBeEnabled();
  });

  it("falls back to a generic message when the error has no message", async () => {
    mockedAxios.post.mockRejectedValue(new Error("Network Error"));
    const { user } = renderForm();
    await fillForm(user);
    await submit(user);

    expect(await screen.findByText("Failed to create user")).toBeInTheDocument();
  });

  it("sends trimmed values to the API", async () => {
    mockedAxios.post.mockResolvedValue({ data: { user: { id: "3" } } });
    const { user, onSuccess } = renderForm();
    await fillForm(user, {
      name: "  Carol Agent  ",
      email: validInput.email,
      password: "  password123  ",
    });
    await submit(user);

    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(mockedAxios.post).toHaveBeenCalledWith("/api/users", validInput);
  });

  it("accepts a name of exactly 3 characters and a password of exactly 8", async () => {
    mockedAxios.post.mockResolvedValue({ data: { user: { id: "3" } } });
    const { user, onSuccess } = renderForm();
    await fillForm(user, { name: "Bob", email: validInput.email, password: "12345678" });
    await submit(user);

    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(mockedAxios.post).toHaveBeenCalledWith("/api/users", {
      name: "Bob",
      email: validInput.email,
      password: "12345678",
    });
  });

  it("only flags the fields that are invalid", async () => {
    const { user } = renderForm();
    await fillForm(user, { ...validInput, email: "not-an-email" });
    await submit(user);

    expect(await screen.findByText("Invalid email address")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Name")).toHaveAttribute("aria-invalid", "false");
    expect(screen.getByLabelText("Password")).toHaveAttribute("aria-invalid", "false");
    expect(screen.queryByText("Name must be at least 3 characters")).not.toBeInTheDocument();
    expect(screen.queryByText("Password must be at least 8 characters")).not.toBeInTheDocument();
  });

  it("clears a field's error once it is corrected", async () => {
    const { user } = renderForm();
    await fillForm(user, { ...validInput, name: "Al" });
    await submit(user);
    expect(await screen.findByText("Name must be at least 3 characters")).toBeInTheDocument();

    await user.type(screen.getByLabelText("Name"), "ice");

    await waitFor(() =>
      expect(screen.queryByText("Name must be at least 3 characters")).not.toBeInTheDocument(),
    );
    expect(screen.getByLabelText("Name")).toHaveAttribute("aria-invalid", "false");
  });

  it("submits when Enter is pressed in a field", async () => {
    mockedAxios.post.mockResolvedValue({ data: { user: { id: "3" } } });
    const { user, onSuccess } = renderForm();
    await fillForm(user);
    await user.type(screen.getByLabelText("Password"), "{Enter}");

    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    expect(mockedAxios.post).toHaveBeenCalledTimes(1);
  });

  it("refreshes the users list before calling onSuccess", async () => {
    mockedAxios.post.mockResolvedValue({ data: { user: { id: "3" } } });
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    const onSuccess = vi.fn(() => {
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ["users"] });
    });
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={queryClient}>
        <UserForm onSuccess={onSuccess} />
      </QueryClientProvider>,
    );
    await fillForm(user);
    await submit(user);

    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["users"] });
  });

  it("can be resubmitted after a server error, which then clears", async () => {
    mockedAxios.post
      .mockRejectedValueOnce({
        isAxiosError: true,
        response: { status: 409, data: { error: "Email already exists" } },
      })
      .mockResolvedValueOnce({ data: { user: { id: "3" } } });
    const { user, onSuccess } = renderForm();
    await fillForm(user);
    await submit(user);
    expect(await screen.findByText("Email already exists")).toBeInTheDocument();

    await user.clear(screen.getByLabelText("Email"));
    await user.type(screen.getByLabelText("Email"), "carol2@example.com");
    await submit(user);

    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    expect(screen.queryByText("Email already exists")).not.toBeInTheDocument();
    expect(mockedAxios.post).toHaveBeenLastCalledWith("/api/users", {
      ...validInput,
      email: "carol2@example.com",
    });
  });
});

describe("UserForm (edit)", () => {
  const existingUser = { id: "u1", name: "Alice Admin", email: "alice@example.com" };

  function renderEditForm() {
    const onSuccess = vi.fn();
    renderWithQuery(<UserForm user={existingUser} onSuccess={onSuccess} />);
    return { onSuccess, user: userEvent.setup() };
  }

  const save = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole("button", { name: "Save Changes" }));

  it("fills in the user's name and email and leaves the password blank", () => {
    renderEditForm();

    expect(screen.getByLabelText("Name")).toHaveValue("Alice Admin");
    expect(screen.getByLabelText("Email")).toHaveValue("alice@example.com");
    expect(screen.getByLabelText("Password")).toHaveValue("");
    expect(screen.getByLabelText("Password")).toHaveAttribute(
      "placeholder",
      "Leave blank to keep current",
    );
    expect(screen.getByRole("button", { name: "Save Changes" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create User" })).not.toBeInTheDocument();
  });

  it("saves changes with a blank password and calls onSuccess", async () => {
    mockedAxios.put.mockResolvedValue({ data: { user: { id: "u1" } } });
    const { user, onSuccess } = renderEditForm();

    await user.clear(screen.getByLabelText("Name"));
    await user.type(screen.getByLabelText("Name"), "Alice Updated");
    await save(user);

    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    expect(mockedAxios.put).toHaveBeenCalledWith("/api/users/u1", {
      name: "Alice Updated",
      email: "alice@example.com",
      password: "",
    });
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });

  it("sends a new password when one is entered", async () => {
    mockedAxios.put.mockResolvedValue({ data: { user: { id: "u1" } } });
    const { user, onSuccess } = renderEditForm();

    await user.type(screen.getByLabelText("Password"), "newpassword123");
    await save(user);

    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(mockedAxios.put).toHaveBeenCalledWith("/api/users/u1", {
      name: "Alice Admin",
      email: "alice@example.com",
      password: "newpassword123",
    });
  });

  it("rejects a new password shorter than 8 characters", async () => {
    const { user } = renderEditForm();

    await user.type(screen.getByLabelText("Password"), "short");
    await save(user);

    expect(await screen.findByText("Password must be at least 8 characters")).toBeInTheDocument();
    expect(mockedAxios.put).not.toHaveBeenCalled();
  });

  it("treats a password of only spaces as blank", async () => {
    const { user } = renderEditForm();

    await user.type(screen.getByLabelText("Password"), "     ");
    await save(user);

    // Trimmed to "", which means "keep the current password".
    await waitFor(() => expect(mockedAxios.put).toHaveBeenCalled());
    expect(mockedAxios.put.mock.calls[0]?.[1]).toMatchObject({ password: "" });
  });

  it("validates name and email the same way as when creating", async () => {
    const { user } = renderEditForm();

    await user.clear(screen.getByLabelText("Name"));
    await user.type(screen.getByLabelText("Name"), "Al");
    await user.clear(screen.getByLabelText("Email"));
    await user.type(screen.getByLabelText("Email"), "not-an-email");
    await save(user);

    expect(await screen.findByText("Name must be at least 3 characters")).toBeInTheDocument();
    expect(screen.getByText("Invalid email address")).toBeInTheDocument();
    expect(mockedAxios.put).not.toHaveBeenCalled();
  });

  it("disables the button and shows progress while saving", async () => {
    mockedAxios.put.mockReturnValue(new Promise(() => {}));
    const { user } = renderEditForm();
    await save(user);

    expect(await screen.findByRole("button", { name: "Saving..." })).toBeDisabled();
  });

  it("shows the server's error message when saving fails", async () => {
    mockedAxios.put.mockRejectedValue({
      isAxiosError: true,
      response: { status: 409, data: { error: "Email already exists" } },
    });
    const { user, onSuccess } = renderEditForm();
    await save(user);

    expect(await screen.findByText("Email already exists")).toBeInTheDocument();
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("falls back to a generic update message", async () => {
    mockedAxios.put.mockRejectedValue(new Error("Network Error"));
    const { user } = renderEditForm();
    await save(user);

    expect(await screen.findByText("Failed to update user")).toBeInTheDocument();
  });
});
