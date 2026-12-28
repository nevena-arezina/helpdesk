import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import axios from "axios";
import { renderWithQuery } from "@/test/render";
import CreateUserForm from "./CreateUserForm";

vi.mock("axios");
const mockedAxios = vi.mocked(axios, { deep: true });

const validInput = {
  name: "Carol Agent",
  email: "carol@example.com",
  password: "password123",
};

function renderForm() {
  const onSuccess = vi.fn();
  renderWithQuery(<CreateUserForm onSuccess={onSuccess} />);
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

describe("CreateUserForm", () => {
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
});
