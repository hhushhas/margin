import { getPaperDetails } from "@/lib/arxiv";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: RouteContext<"/api/papers/[paperId]">,
) {
  try {
    const { paperId } = await context.params;
    const paper = await getPaperDetails(paperId);

    return Response.json({ paper });
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error ? error.message : "Unable to load paper.",
      },
      { status: 500 },
    );
  }
}
