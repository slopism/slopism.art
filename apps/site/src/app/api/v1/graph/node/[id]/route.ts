import { NextResponse } from "next/server";
import { getNodeWithEdges } from "@/services/node.service";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const result = await getNodeWithEdges(id);

  if (!result) {
    return NextResponse.json(
      { error: "Node not found", code: "NOT_FOUND" },
      { status: 404 },
    );
  }

  return NextResponse.json(result);
}
