import { describe, it, expect } from "vitest";
import { hashChain } from "./hash";

describe("hashChain", () => {
  it("produces the same hash for same IDs in different order", () => {
    const hash1 = hashChain(["a", "b", "c"]);
    const hash2 = hashChain(["c", "a", "b"]);
    expect(hash1).toBe(hash2);
  });

  it("produces different hashes for different IDs", () => {
    const hash1 = hashChain(["a", "b", "c"]);
    const hash2 = hashChain(["a", "b", "d"]);
    expect(hash1).not.toBe(hash2);
  });

  it("returns a 64-character hex string (SHA-256)", () => {
    const hash = hashChain(["a", "b"]);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("is deterministic", () => {
    const hash1 = hashChain(["x", "y", "z"]);
    const hash2 = hashChain(["x", "y", "z"]);
    expect(hash1).toBe(hash2);
  });
});
