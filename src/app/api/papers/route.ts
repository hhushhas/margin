import { NextRequest } from "next/server";
import { getRecentPapers, searchPapers } from "@/lib/arxiv";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const query = request.nextUrl.searchParams.get("q")?.trim() ?? "";
    const papers = query ? await searchPapers(query) : await getRecentPapers();

    return Response.json({ papers });
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error ? error.message : "Unable to load papers.",
      },
      { status: 500 },
    );
  }
}
