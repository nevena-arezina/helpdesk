import { describe, expect, it } from "bun:test";
import { parseId } from "./parse-id";

describe("parseId", () => {
  it.each([
    ["1", 1],
    ["42", 42],
    [7, 7],
  ])("parses %p as %p", (raw, id) => {
    expect(parseId(raw)).toBe(id);
  });

  it.each(["0", "-1", "1.5", "abc", "", "1e3x", undefined, null])(
    "rejects %p",
    (raw) => {
      expect(parseId(raw)).toBeNull();
    },
  );
});
