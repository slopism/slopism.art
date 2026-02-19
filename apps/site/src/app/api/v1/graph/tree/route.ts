import { NextResponse } from "next/server";
import { getRoot } from "@/services/octree.service";

export async function GET() {
  const root = await getRoot();

  if (!root) {
    return NextResponse.json(
      { error: "Octree not built yet", code: "NOT_FOUND" },
      { status: 404 },
    );
  }

  return NextResponse.json(root);
}
