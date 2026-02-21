import { NextResponse } from "next/server";
import { getRoot, parseOctreeLayers } from "@/services/octree.service";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const layers = parseOctreeLayers(params.get("layers"));
  const root = await getRoot(layers);

  if (!root) {
    return NextResponse.json(
      { error: "Octree not built yet", code: "NOT_FOUND" },
      { status: 404 },
    );
  }

  return NextResponse.json(root);
}
