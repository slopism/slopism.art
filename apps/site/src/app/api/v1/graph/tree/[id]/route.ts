import { NextResponse } from "next/server";
import { getNode, parseOctreeLayers } from "@/services/octree.service";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const query = new URL(request.url).searchParams;
  const layers = parseOctreeLayers(query.get("layers"));
  const node = await getNode(id, layers);

  if (!node) {
    return NextResponse.json(
      { error: "Octree node not found", code: "NOT_FOUND" },
      { status: 404 },
    );
  }

  return NextResponse.json(node);
}
