import { describe, it, expect } from "vitest";
import {
  encryptClaim,
  decryptClaim,
  computeAid,
  randomBid,
} from "../lib/claim-crypto";

// 25-char CUID-like string
const NODE_ID = "cm1234567890abcdefghijklm";
const AGENT_ID = "agent-test-123";

describe("claim-crypto", () => {
  describe("encryptClaim + decryptClaim roundtrip", () => {
    it("decrypts to the original nodeId, bid, and matching aid", () => {
      const bid = 42;
      const token = encryptClaim(NODE_ID, AGENT_ID, bid);
      const decoded = decryptClaim(token);

      expect(decoded).not.toBeNull();
      expect(decoded!.nid).toBe(NODE_ID);
      expect(decoded!.bid).toBe(bid);
      expect(decoded!.aid.equals(computeAid(AGENT_ID))).toBe(true);
    });

    it("sets expiry ~10 minutes in the future", () => {
      const token = encryptClaim(NODE_ID, AGENT_ID, 1);
      const decoded = decryptClaim(token)!;
      const now = Math.floor(Date.now() / 1000);

      // Should expire between 9 and 11 minutes from now
      expect(decoded.exp).toBeGreaterThan(now + 500);
      expect(decoded.exp).toBeLessThanOrEqual(now + 700);
    });

    it("produces different tokens for the same input (random nonce)", () => {
      const t1 = encryptClaim(NODE_ID, AGENT_ID, 42);
      const t2 = encryptClaim(NODE_ID, AGENT_ID, 42);
      expect(t1).not.toBe(t2);
    });

    it("preserves large bid values", () => {
      const bigBid = 0xffffffff;
      const token = encryptClaim(NODE_ID, AGENT_ID, bigBid);
      const decoded = decryptClaim(token)!;
      expect(decoded.bid).toBe(bigBid);
    });
  });

  describe("computeAid", () => {
    it("returns a 4-byte buffer", () => {
      const aid = computeAid(AGENT_ID);
      expect(Buffer.isBuffer(aid)).toBe(true);
      expect(aid.length).toBe(4);
    });

    it("is deterministic for the same agent", () => {
      const a1 = computeAid(AGENT_ID);
      const a2 = computeAid(AGENT_ID);
      expect(a1.equals(a2)).toBe(true);
    });

    it("differs for different agents", () => {
      const a1 = computeAid("agent-a");
      const a2 = computeAid("agent-b");
      expect(a1.equals(a2)).toBe(false);
    });
  });

  describe("decryptClaim with invalid input", () => {
    it("returns null for empty string", () => {
      expect(decryptClaim("")).toBeNull();
    });

    it("returns null for wrong-length token", () => {
      expect(decryptClaim("AAAA")).toBeNull();
    });

    it("returns null for malformed base64", () => {
      expect(decryptClaim("not!valid!base64!@#$")).toBeNull();
    });

    it("decrypts garbage to a garbage nid (caught downstream by DB lookup)", () => {
      // 45 bytes of random data, base64url-encoded
      const fakeToken = Buffer.alloc(45, 0xff).toString("base64url");
      const decoded = decryptClaim(fakeToken);
      // It decrypts but the nid will be garbage — that's by design
      // (no auth tag; DB lookup rejects nonexistent nid)
      expect(decoded).not.toBeNull();
    });
  });

  describe("randomBid", () => {
    it("returns a non-negative integer", () => {
      const bid = randomBid();
      expect(Number.isInteger(bid)).toBe(true);
      expect(bid).toBeGreaterThanOrEqual(0);
    });

    it("produces varied values", () => {
      const bids = new Set(Array.from({ length: 20 }, randomBid));
      expect(bids.size).toBeGreaterThan(1);
    });
  });
});
