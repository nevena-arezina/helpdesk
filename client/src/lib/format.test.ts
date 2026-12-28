import { describe, it, expect } from "vitest";
import { formatDate, formatDateTime } from "./format";

// Built from local parts so the tests pass in any time zone.
const local = (y: number, m: number, d: number, h = 0, min = 0) =>
  new Date(y, m - 1, d, h, min).toISOString();

describe("formatDate", () => {
  it("formats as dd.mm.yyyy with leading zeros", () => {
    expect(formatDate(local(2025, 3, 1))).toBe("01.03.2025");
    expect(formatDate(local(2026, 12, 28))).toBe("28.12.2026");
  });
});

describe("formatDateTime", () => {
  it("adds 24-hour time with leading zeros", () => {
    expect(formatDateTime(local(2025, 3, 1, 9, 5))).toBe("01.03.2025 09:05");
    expect(formatDateTime(local(2026, 12, 28, 13, 39))).toBe("28.12.2026 13:39");
  });

  it("shows midnight as 00:00", () => {
    expect(formatDateTime(local(2025, 1, 31, 0, 0))).toBe("31.01.2025 00:00");
  });
});
