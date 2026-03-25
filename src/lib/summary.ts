const compact = (value: string | undefined) =>
  (value ?? "").replace(/\s+/g, " ").trim();

const pickSentences = (value: string, count: number) =>
  compact(value)
    .split(/(?<=[.!?])\s+/)
    .filter(Boolean)
    .slice(0, count);

const extractTaggedSection = (value: string, tag: string) => {
  const match = value.match(new RegExp(`${tag}:([\\s\\S]*?)(\\n[A-Z_]+:|$)`));
  return compact(match?.[1]);
};

const createFallbackSummary = (paper: {
  title: string;
  abstract: string;
  plainText?: string;
  sections?: string[];
}) => {
  const sentences = pickSentences(paper.abstract, 4);
  const oneLiner = sentences[0] ?? `A paper about ${paper.title}.`;
  const bullets = [
    sentences[0] ?? "Introduces the paper's core claim.",
    sentences[1] ?? "Explains the setup or method at a high level.",
    sentences[2] ?? "Signals the main practical takeaway.",
  ].filter(Boolean);

  return {
    oneLiner,
    bullets,
    whyItMatters:
      sentences[1] ??
      "Useful for quickly deciding whether this paper deserves a deeper read.",
    audioScript: `${paper.title}. ${sentences.join(" ")}`.trim(),
    source: "fallback",
  };
};

const parseModelSummary = (
  raw: string,
  paper: {
    title: string;
    abstract: string;
  },
) => {
  const fallback = createFallbackSummary(paper);
  const oneLiner = extractTaggedSection(raw, "TLDR") || fallback.oneLiner;
  const whyItMatters =
    extractTaggedSection(raw, "WHY_IT_MATTERS") || fallback.whyItMatters;
  const audioScript =
    extractTaggedSection(raw, "AUDIO_SCRIPT") || fallback.audioScript;
  const bullets = extractTaggedSection(raw, "KEY_POINTS")
    .split(/\n+/)
    .map((line) => compact(line.replace(/^[-*]\s*/, "")))
    .filter(Boolean)
    .slice(0, 4);

  return {
    oneLiner,
    bullets: bullets.length ? bullets : fallback.bullets,
    whyItMatters,
    audioScript,
    source: "openai",
  };
};

export const summarizePaper = async (paper: {
  title: string;
  abstract: string;
  plainText?: string;
  sections?: string[];
}) => {
  if (!process.env.OPENAI_API_KEY) {
    return createFallbackSummary(paper);
  }

  const excerpt = compact(paper.plainText).slice(0, 12000);
  const sections = paper.sections?.slice(0, 6).join(", ") || "not available";

  try {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
        input: [
          {
            role: "system",
            content: [
              {
                type: "text",
                text: [
                  "You summarize research papers for a fast-reading interface.",
                  "Be precise, terse, grounded, and non-hype.",
                  "Return plain text only with these exact labels:",
                  "TLDR:",
                  "KEY_POINTS:",
                  "- bullet",
                  "- bullet",
                  "- bullet",
                  "WHY_IT_MATTERS:",
                  "AUDIO_SCRIPT:",
                ].join("\n"),
              },
            ],
          },
          {
            role: "user",
            content: [
              {
                type: "text",
                text: [
                  `Title: ${paper.title}`,
                  `Abstract: ${paper.abstract}`,
                  `Sections: ${sections}`,
                  `Body excerpt: ${excerpt}`,
                ].join("\n\n"),
              },
            ],
          },
        ],
      }),
    });

    if (!response.ok) {
      throw new Error(`Summary request failed: ${response.status}`);
    }

    const data = await response.json();
    const text =
      data.output_text ||
      data.output?.[0]?.content?.find((item: { text?: string }) => item.text)
        ?.text;

    return parseModelSummary(text ?? "", paper);
  } catch {
    return createFallbackSummary(paper);
  }
};

export type PaperSummary = Awaited<ReturnType<typeof summarizePaper>>;
