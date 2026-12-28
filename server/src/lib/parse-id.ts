// Parses a numeric route param such as req.params.id.
// Returns a positive integer, or null when the value isn't one.
export function parseId(raw: unknown): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}
