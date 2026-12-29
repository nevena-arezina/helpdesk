import type { PaginationState } from "@tanstack/react-table";

const pad = (n: number) => String(n).padStart(2, "0");

// "01.03.2025", in the viewer's time zone.
export function formatDate(iso: string) {
  const date = new Date(iso);
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`;
}

// "01.03.2025 14:05": 24-hour time, in the viewer's time zone.
export function formatDateTime(iso: string) {
  const date = new Date(iso);
  return `${formatDate(iso)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const relativeFormat = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

// "just now", "5 minutes ago", "yesterday", "3 days ago". Anything a week old
// or more is shown as a date and time, like formatDateTime.
export function formatRelative(iso: string, now = new Date()) {
  const seconds = Math.round((now.getTime() - new Date(iso).getTime()) / 1000);
  if (seconds < 0 || seconds >= 7 * 24 * 60 * 60) return formatDateTime(iso);
  if (seconds < 60) return "just now";
  if (seconds < 60 * 60) return relativeFormat.format(-Math.floor(seconds / 60), "minute");
  if (seconds < 24 * 60 * 60) return relativeFormat.format(-Math.floor(seconds / 3600), "hour");
  return relativeFormat.format(-Math.floor(seconds / 86400), "day");
}

// "Alice Smith" → "AS": first and last word only.
export function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? [words[0]!, words.at(-1)!] : words;
  return letters.map((word) => word[0]!.toUpperCase()).join("");
}

// "Showing 11–20 of 95" for the current page.
export function pageRange({ pageIndex, pageSize }: PaginationState, total: number) {
  const from = pageIndex * pageSize + 1;
  const to = Math.min((pageIndex + 1) * pageSize, total);
  return `Showing ${from}–${to} of ${total}`;
}
