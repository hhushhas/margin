import { load } from "cheerio";
import { XMLParser } from "fast-xml-parser";
import { samplePapers } from "./sample-papers";

const atomParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "",
  removeNSPrefix: true,
  parseTagValue: false,
  trimValues: true,
  isArray: (name) =>
    name === "entry" ||
    name === "author" ||
    name === "category" ||
    name === "link",
});

const compact = (value: string | undefined) =>
  (value ?? "").replace(/\s+/g, " ").trim();

const normalizeId = (value: string) =>
  value
    .replace(/^https?:\/\/arxiv\.org\/abs\//, "")
    .replace(/^https?:\/\/export\.arxiv\.org\/abs\//, "")
    .replace(/^arXiv:/i, "")
    .replace(/v\d+$/, "")
    .trim();

const toAbsoluteUrl = (value: string | undefined) => {
  if (!value) {
    return value;
  }

  if (value.startsWith("http://") || value.startsWith("https://")) {
    return value;
  }

  if (value.startsWith("//")) {
    return `https:${value}`;
  }

  return `https://arxiv.org${value}`;
};

const escapeHtml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const arrayify = <T>(value: T | T[] | undefined) =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];

const parseEntry = (
  entry: Record<string, unknown> & {
    id?: string;
    title?: string;
    summary?: string;
    published?: string;
    updated?: string;
    link?: { href?: string; title?: string } | Array<{ href?: string; title?: string }>;
    author?: { name?: string } | Array<{ name?: string }>;
    category?: { term?: string } | Array<{ term?: string }>;
  },
) => {
  const versionedId = entry.id?.split("/").pop() ?? "";
  const id = normalizeId(entry.id ?? "");
  const links = arrayify(entry.link);
  const pdfUrl =
    links.find((link) => link?.title === "pdf")?.href ??
    `https://arxiv.org/pdf/${versionedId || id}`;

  return {
    id,
    versionedId: versionedId || `${id}v1`,
    title: compact(entry.title),
    abstract: compact(entry.summary),
    authors: arrayify(entry.author)
      .map((author) => compact(author?.name))
      .filter((author): author is string => Boolean(author)),
    categories: arrayify(entry.category)
      .map((category) => category?.term)
      .filter((category): category is string => Boolean(category)),
    publishedAt: entry.published ?? "",
    updatedAt: entry.updated ?? "",
    pdfUrl,
    absUrl: `https://arxiv.org/abs/${versionedId || id}`,
  };
};

const parseFeed = (xml: string) => {
  const parsed = atomParser.parse(xml);
  return arrayify(parsed?.feed?.entry).map(parseEntry);
};

const fetchFeed = async (query: URLSearchParams) => {
  const response = await fetch(
    `https://export.arxiv.org/api/query?${query.toString()}`,
    {
      headers: {
        Accept: "application/atom+xml",
      },
      next: { revalidate: 3600 },
    },
  );

  if (!response.ok) {
    throw new Error(`arXiv metadata fetch failed: ${response.status}`);
  }

  return parseFeed(await response.text());
};

const extractPaperContent = (html: string, fallbackText: string) => {
  const $ = load(html);
  const article = $("article").first();

  if (!article.length) {
    return {
      articleHtml: `<p>${escapeHtml(fallbackText)}</p>`,
      plainText: fallbackText,
      sections: [],
      htmlAvailable: false,
    };
  }

  article.find("script, style").remove();
  article.find(".ltx_page_navbar, .ltx_page_footer, .ltx_role_toc").remove();
  article.find(".ltx_note_outer, .ltx_note_mark").remove();

  article.find("[src]").each((_, element) => {
    const current = $(element).attr("src");
    $(element).attr("src", toAbsoluteUrl(current));
  });

  article.find("[href]").each((_, element) => {
    const current = $(element).attr("href");
    $(element).attr("href", toAbsoluteUrl(current));
  });

  const sections = article
    .find("h2, h3")
    .map((_, element) => compact($(element).text()))
    .get()
    .filter(Boolean)
    .slice(0, 8);

  const plainText = compact(article.text());

  return {
    articleHtml: article.html() ?? `<p>${escapeHtml(fallbackText)}</p>`,
    plainText: plainText || fallbackText,
    sections,
    htmlAvailable: true,
  };
};

export const getRecentPapers = async () => {
  const query = new URLSearchParams({
    search_query: "cat:cs.AI OR cat:cs.LG OR cat:cs.CL",
    sortBy: "submittedDate",
    sortOrder: "descending",
    max_results: "12",
  });

  return fetchFeed(query);
};

export const searchPapers = async (rawQuery: string) => {
  const query = rawQuery.trim();

  if (!query) {
    return getRecentPapers();
  }

  const params = new URLSearchParams({
    search_query: `all:${query}`,
    sortBy: "relevance",
    sortOrder: "descending",
    max_results: "12",
  });

  return fetchFeed(params);
};

export const getPaperDetails = async (paperId: string) => {
  const id = normalizeId(paperId);
  const metadataQuery = new URLSearchParams({ id_list: id });

  const [metadataResponse, htmlResponse] = await Promise.all([
    fetchFeed(metadataQuery),
    fetch(`https://arxiv.org/html/${id}`, {
      headers: {
        Accept: "text/html",
      },
      next: { revalidate: 3600 },
    }),
  ]);

  const paper = metadataResponse[0] ?? samplePapers[0];
  const fallbackText = paper.abstract || "Paper summary unavailable.";
  const html = htmlResponse.ok ? await htmlResponse.text() : "";
  const content = html
    ? extractPaperContent(html, fallbackText)
    : {
        articleHtml: `<p>${escapeHtml(fallbackText)}</p>`,
        plainText: fallbackText,
        sections: [],
        htmlAvailable: false,
      };

  return {
    ...paper,
    ...content,
    sourceUrl: content.htmlAvailable
      ? `https://arxiv.org/html/${id}`
      : paper.absUrl || `https://arxiv.org/abs/${id}`,
  };
};

export type Paper = Awaited<ReturnType<typeof getRecentPapers>>[number];
export type PaperDetails = Awaited<ReturnType<typeof getPaperDetails>>;
