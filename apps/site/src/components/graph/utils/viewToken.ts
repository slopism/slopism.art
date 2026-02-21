import type { GraphLayerVisibility } from "../graphDebugTypes";

type RawViewToken = {
  v: 1;
  c: [number, number, number];
  t: [number, number, number];
  f: number;
  ar: 0 | 1;
  l?: GraphLayerVisibility;
  cid?: string;
};

export type GraphViewSnapshot = {
  camera: { x: number; y: number; z: number };
  target: { x: number; y: number; z: number };
  fov: number;
  autoRotate: boolean;
  layerVisibility?: GraphLayerVisibility;
  chainId?: string;
};

const TOKEN_PREFIX = "gv1_";

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x4000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(base64Url: string): Uint8Array {
  const padded = base64Url.replace(/-/g, "+").replace(/_/g, "/")
    + "=".repeat((4 - (base64Url.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

function toRaw(snapshot: GraphViewSnapshot): RawViewToken {
  return {
    v: 1,
    c: [snapshot.camera.x, snapshot.camera.y, snapshot.camera.z],
    t: [snapshot.target.x, snapshot.target.y, snapshot.target.z],
    f: snapshot.fov,
    ar: snapshot.autoRotate ? 1 : 0,
    l: snapshot.layerVisibility,
    cid: snapshot.chainId,
  };
}

function fromRaw(raw: RawViewToken): GraphViewSnapshot {
  return {
    camera: { x: raw.c[0], y: raw.c[1], z: raw.c[2] },
    target: { x: raw.t[0], y: raw.t[1], z: raw.t[2] },
    fov: raw.f,
    autoRotate: raw.ar === 1,
    layerVisibility: raw.l,
    chainId: raw.cid,
  };
}

function isFinite3(arr: unknown): arr is [number, number, number] {
  return Array.isArray(arr) &&
    arr.length === 3 &&
    arr.every((value) => typeof value === "number" && Number.isFinite(value));
}

function isValidRaw(raw: unknown): raw is RawViewToken {
  if (typeof raw !== "object" || raw === null) return false;
  const value = raw as Partial<RawViewToken>;
  if (value.v !== 1) return false;
  if (!isFinite3(value.c) || !isFinite3(value.t)) return false;
  if (typeof value.f !== "number" || !Number.isFinite(value.f)) return false;
  if (value.ar !== 0 && value.ar !== 1) return false;
  if (value.l && typeof value.l !== "object") return false;
  return true;
}

export function encodeGraphViewToken(snapshot: GraphViewSnapshot): string {
  const json = JSON.stringify(toRaw(snapshot));
  const bytes = new TextEncoder().encode(json);
  return `${TOKEN_PREFIX}${toBase64Url(bytes)}`;
}

export function decodeGraphViewToken(token: string): GraphViewSnapshot | null {
  if (!token.startsWith(TOKEN_PREFIX)) return null;
  const payload = token.slice(TOKEN_PREFIX.length).trim();
  if (!payload) return null;

  try {
    const bytes = fromBase64Url(payload);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as unknown;
    if (!isValidRaw(parsed)) return null;
    return fromRaw(parsed);
  } catch {
    return null;
  }
}
