import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getNodeTextLabels } from "@/services/node.service";

const querySchema = z.object({
  ids: z.string().optional(),
  mode: z.enum(["snippet", "full"]).optional(),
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

  const parsedIds = z.array(z.string().min(1)).max(160).safeParse(ids);
  if (!parsedIds.success) {
    return NextResponse.json(
      { error: parsedIds.error.flatten(), code: "VALIDATION_ERROR" },
      { status: 422 },
    );
  }

  const mode = parsed.data.mode ?? "snippet";
  const labels = await getNodeTextLabels(parsedIds.data, mode);
  return NextResponse.json({ labels });
}
