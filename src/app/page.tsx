import { ReaderApp } from "@/components/reader-app";
import { getRecentPapers } from "@/lib/arxiv";
import { samplePapers } from "@/lib/sample-papers";

export default async function Home() {
  let papers = [...samplePapers];

  try {
    const livePapers = await getRecentPapers();
    papers = livePapers.length ? livePapers : papers;
  } catch {}

  return <ReaderApp initialPapers={papers} />;
}
