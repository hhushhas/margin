import { summarizePaper } from "@/lib/summary";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const paper = await request.json();
    const summary = await summarizePaper(paper);

    return Response.json({ summary });
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error ? error.message : "Unable to summarize paper.",
      },
      { status: 500 },
    );
  }
}
