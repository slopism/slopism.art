import { NextResponse } from "next/server";
import { getNode } from "@/services/octree.service";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const node = await getNode(id);

  if (!node) {
    return NextResponse.json(
      { error: "Octree node not found", code: "NOT_FOUND" },
      { status: 404 },
    );
  }

  return NextResponse.json(node);
}
