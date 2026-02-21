import { NextResponse } from "next/server";
import { getChainOverlay } from "@/services/chain.service";

export async function GET() {
  const overlay = await getChainOverlay("random");
  if (!overlay) {
    return NextResponse.json({ positions: [], nodeIds: [] });
  }
  return NextResponse.json(overlay);
}
