import { NextResponse } from "next/server";
import { getChain } from "@/services/chain.service";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const chain = await getChain(id);

  if (!chain) {
    return NextResponse.json(
      { error: "Chain not found", code: "NOT_FOUND" },
      { status: 404 },
    );
  }

  return NextResponse.json(chain);
}
