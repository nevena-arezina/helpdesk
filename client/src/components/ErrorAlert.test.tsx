import { render, screen } from "@testing-library/react";
import { AxiosError, AxiosHeaders } from "axios";
import { describe, expect, it } from "vitest";
import ErrorAlert from "./ErrorAlert";

function axiosError(data: unknown) {
  return new AxiosError("Request failed", "ERR_BAD_REQUEST", undefined, undefined, {
    data,
    status: 400,
    statusText: "Bad Request",
    headers: {},
    config: { headers: new AxiosHeaders() },
  });
}

describe("ErrorAlert", () => {
  it("shows a static message", () => {
    render(<ErrorAlert message="Failed to load data" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Failed to load data");
  });

  it("shows the server's error message", () => {
    render(<ErrorAlert error={axiosError({ error: "Email taken" })} fallback="Failed to save" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Email taken");
  });

  it("shows the fallback when the server sends no message", () => {
    render(<ErrorAlert error={axiosError({})} fallback="Failed to save" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Failed to save");
  });

  it("shows the fallback for a non-Axios error", () => {
    render(<ErrorAlert error={new Error("boom")} fallback="Failed to save" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Failed to save");
  });

  it("renders nothing when there is no error", () => {
    render(<ErrorAlert error={null} fallback="Failed to save" />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
