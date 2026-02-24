/**
 * Stateless encrypted claim tokens for agent node discovery.
 *
 * Binary layout (45 raw bytes → ~60 base64url chars):
 *   [nonce: 8B][encrypted payload: 37B]
 *
 * Decrypted payload:
 *   [nid: 25B (CUID string)][aid: 4B (HMAC trunc)][bid: 4B (uint32)][exp: 4B (unix uint32)]
 *
 * Cipher: AES-256-CTR. Node (8-byte nonce) is zero-padded to 16-byte IV.
 * No auth tag — DB checks serve as authentication (garbage → nonexistent nid → rejected).
 */

import crypto from "crypto";
import { settings } from "../settings";

const NONCE_SIZE = 8;
const NID_SIZE = 25;
const AID_SIZE = 4;
const BID_SIZE = 4;
const EXP_SIZE = 4;
const PAYLOAD_SIZE = NID_SIZE + AID_SIZE + BID_SIZE + EXP_SIZE; // 37
const TOKEN_RAW_SIZE = NONCE_SIZE + PAYLOAD_SIZE; // 45
const CLAIM_TTL_SECONDS = 600; // 10 minutes

function getKey(): Buffer {
  // Normalize to exactly 32 bytes via SHA-256 of the secret string
  return crypto.createHash("sha256").update(settings.CLAIM_SECRET).digest();
}

/** HMAC-SHA256(CLAIM_SECRET, agentId) truncated to 4 bytes. */
export function computeAid(agentId: string): Buffer {
  return crypto
    .createHmac("sha256", settings.CLAIM_SECRET)
    .update(agentId)
    .digest()
    .subarray(0, AID_SIZE);
}

/** Generate a random uint32 batch ID. */
export function randomBid(): number {
  return crypto.randomBytes(4).readUInt32BE(0);
}

/**
 * Encrypt a claim for a given node + agent.
 * @param nodeId  25-char CUID of the target node
 * @param agentId The issuing agent's ID (bound into the token)
 * @param bid     Batch ID — all claims from the same search share one bid
 */
export function encryptClaim(
  nodeId: string,
  agentId: string,
  bid: number
): string {
  const nonce = crypto.randomBytes(NONCE_SIZE);
  const payload = Buffer.alloc(PAYLOAD_SIZE);

  // nid: first 25 bytes
  Buffer.from(nodeId, "utf8").copy(payload, 0, 0, NID_SIZE);

  // aid: 4 bytes at offset 25
  computeAid(agentId).copy(payload, NID_SIZE);

  // bid: 4 bytes at offset 29
  payload.writeUInt32BE(bid, NID_SIZE + AID_SIZE);

  // exp: 4 bytes at offset 33 (unix timestamp)
  const exp = Math.floor(Date.now() / 1000) + CLAIM_TTL_SECONDS;
  payload.writeUInt32BE(exp >>> 0, NID_SIZE + AID_SIZE + BID_SIZE);

  // AES-256-CTR needs a 16-byte IV; pad 8-byte nonce with zeroes
  const iv = Buffer.alloc(16);
  nonce.copy(iv, 0);

  const key = getKey();
  const cipher = crypto.createCipheriv("aes-256-ctr", key, iv);
  const encrypted = Buffer.concat([cipher.update(payload), cipher.final()]);

  return Buffer.concat([nonce, encrypted]).toString("base64url");
}

export type DecryptedClaim = {
  nid: string;
  aid: Buffer;
  bid: number;
  exp: number;
};

/**
 * Decrypt a claim token.
 * Returns null if the token is malformed (wrong length, bad base64).
 * Garbage decryption is caught downstream (nid won't exist in DB).
 */
export function decryptClaim(token: string): DecryptedClaim | null {
  try {
    const raw = Buffer.from(token, "base64url");
    if (raw.length !== TOKEN_RAW_SIZE) return null;

    const nonce = raw.subarray(0, NONCE_SIZE);
    const encrypted = raw.subarray(NONCE_SIZE);

    const iv = Buffer.alloc(16);
    nonce.copy(iv, 0);

    const key = getKey();
    const decipher = crypto.createDecipheriv("aes-256-ctr", key, iv);
    const payload = Buffer.concat([decipher.update(encrypted), decipher.final()]);

    const nidBuf = payload.subarray(0, NID_SIZE);
    const nullIdx = nidBuf.indexOf(0);
    const nid = nidBuf.subarray(0, nullIdx === -1 ? NID_SIZE : nullIdx).toString("utf8");
    const aid = Buffer.from(payload.subarray(NID_SIZE, NID_SIZE + AID_SIZE));
    const bid = payload.readUInt32BE(NID_SIZE + AID_SIZE);
    const exp = payload.readUInt32BE(NID_SIZE + AID_SIZE + BID_SIZE);

    return { nid, aid, bid, exp };
  } catch {
    return null;
  }
}
