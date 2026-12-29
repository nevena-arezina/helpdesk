import { describe, it, expect } from "vitest";
import { formatDate, formatDateTime, formatDuration, formatRelative } from "./format";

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

const now = new Date("2026-03-10T12:00:00");
const ago = (seconds: number) => new Date(now.getTime() - seconds * 1000).toISOString();

describe("formatRelative", () => {
  it.each([
    [0, "just now"],
    [59, "just now"],
    [60, "1 minute ago"],
    [5 * 60 + 30, "5 minutes ago"],
    [60 * 60, "1 hour ago"],
    [23 * 60 * 60, "23 hours ago"],
    [24 * 60 * 60, "yesterday"],
    [3 * 24 * 60 * 60, "3 days ago"],
  ])("shows %i seconds ago as %s", (seconds, expected) => {
    expect(formatRelative(ago(seconds), now)).toBe(expected);
  });

  it("shows the date and time from a week ago on", () => {
    const iso = ago(7 * 24 * 60 * 60);
    expect(formatRelative(iso, now)).toBe(formatDateTime(iso));
  });

  it("shows the date and time for times in the future", () => {
    const iso = ago(-60);
    expect(formatRelative(iso, now)).toBe(formatDateTime(iso));
  });
});

describe("formatDuration", () => {
  it.each([
    [0, "N/A"],
    [59, "0m"],
    [35 * 60, "35m"],
    [4 * 3600 + 12 * 60, "4h 12m"],
    [86400 + 3600 * 5 + 60 * 30, "1d 5h"],
  ])("formats %i seconds as %s", (seconds, expected) => {
    expect(formatDuration(seconds)).toBe(expected);
  });
});
