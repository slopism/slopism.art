import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getNodeLabelSnippets } from "@/services/node.service";

const querySchema = z.object({
  ids: z.string().optional(),
});

export async function GET(req: NextRequest) {
  const searchParams = Object.fromEntries(req.nextUrl.searchParams);
  const parsed = querySchema.safeParse(searchParams);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten(), code: "VALIDATION_ERROR" },
      { status: 422 },
    );
  }

  const ids = (parsed.data.ids ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);

  const parsedIds = z.array(z.string().min(1)).max(12).safeParse(ids);
  if (!parsedIds.success) {
    return NextResponse.json(
      { error: parsedIds.error.flatten(), code: "VALIDATION_ERROR" },
      { status: 422 },
    );
  }

  const labels = await getNodeLabelSnippets(parsedIds.data);
  return NextResponse.json({ labels });
}
