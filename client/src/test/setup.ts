import "@testing-library/jest-dom/vitest";

// jsdom has no ResizeObserver. Nothing resizes in tests, so it never fires.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
