import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signIn, useSession } from "@/lib/auth-client";
import LoginPage from "./LoginPage";

vi.mock("@/lib/auth-client", () => ({
  signIn: { email: vi.fn() },
  useSession: vi.fn(),
}));
const mockedSignIn = vi.mocked(signIn.email);

function renderPage() {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={["/login"]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={<p>Dashboard</p>} />
      </Routes>
    </MemoryRouter>,
  );
  return user;
}

async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>, email: string, password: string) {
  if (email) await user.type(screen.getByLabelText("Email"), email);
  if (password) await user.type(screen.getByLabelText("Password"), password);
  await user.click(screen.getByRole("button", { name: "Sign in" }));
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(useSession).mockReturnValue({ data: null, isPending: false } as ReturnType<
    typeof useSession
  >);
});

describe("LoginPage", () => {
  it("shows an error for each field when submitted empty, without signing in", async () => {
    const user = renderPage();

    await fillAndSubmit(user, "", "");

    expect(await screen.findByText("Please enter a valid email")).toBeInTheDocument();
    expect(screen.getByText("Password is required")).toBeInTheDocument();
    expect(mockedSignIn).not.toHaveBeenCalled();
  });

  it("rejects an invalid email", async () => {
    const user = renderPage();

    await fillAndSubmit(user, "not-an-email", "password123");

    expect(await screen.findByText("Please enter a valid email")).toBeInTheDocument();
    expect(mockedSignIn).not.toHaveBeenCalled();
  });

  it("signs in and goes to the dashboard", async () => {
    mockedSignIn.mockResolvedValue({ data: {}, error: null } as never);
    const user = renderPage();

    await fillAndSubmit(user, "admin@example.com", "password123");

    expect(await screen.findByText("Dashboard")).toBeInTheDocument();
    expect(mockedSignIn).toHaveBeenCalledWith({
      email: "admin@example.com",
      password: "password123",
    });
  });

  it("disables the button and shows progress while signing in", async () => {
    mockedSignIn.mockReturnValue(new Promise(() => {}) as never);
    const user = renderPage();

    await fillAndSubmit(user, "admin@example.com", "password123");

    const button = await screen.findByRole("button", { name: "Signing in..." });
    expect(button).toBeDisabled();
    expect(button.querySelector("[data-slot=spinner]")).toBeInTheDocument();
  });

  it("shows the error from the server and stays on the page", async () => {
    mockedSignIn.mockResolvedValue({
      data: null,
      error: { message: "Invalid email or password" },
    } as never);
    const user = renderPage();

    await fillAndSubmit(user, "admin@example.com", "wrong-password");

    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password");
    expect(screen.queryByText("Dashboard")).not.toBeInTheDocument();
  });

  it("sends an already signed-in user to the dashboard", () => {
    vi.mocked(useSession).mockReturnValue({
      data: { user: { id: "u1" } },
      isPending: false,
    } as ReturnType<typeof useSession>);
    renderPage();

    expect(screen.getByText("Dashboard")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sign in" })).not.toBeInTheDocument();
  });

  it("falls back to a generic message when the error has none", async () => {
    mockedSignIn.mockResolvedValue({ data: null, error: {} } as never);
    const user = renderPage();

    await fillAndSubmit(user, "admin@example.com", "wrong-password");

    expect(await screen.findByRole("alert")).toHaveTextContent("Login failed");
  });
});
