"use client";

import { useDeferredValue, useEffect, useMemo, useState, useTransition } from "react";
import type { Paper, PaperDetails } from "@/lib/arxiv";
import type { PaperSummary } from "@/lib/summary";
import { useSpeech } from "@/hooks/use-speech";
import { PaperContent } from "./paper-content";
import styles from "./reader-app.module.css";

const storageKey = "margin.highlights.v1";

type Highlight = {
  id: string;
  paperId: string;
  title: string;
  text: string;
  createdAt: string;
};

const readHighlights = () => {
  if (typeof window === "undefined") {
    return [] as Highlight[];
  }

  try {
    const stored = window.localStorage.getItem(storageKey);
    return stored ? (JSON.parse(stored) as Highlight[]) : [];
  } catch {
    return [];
  }
};

const niceDate = (value: string) =>
  value
    ? new Intl.DateTimeFormat("en", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(new Date(value))
    : "Today";

export const ReaderApp = ({ initialPapers }: { initialPapers: Paper[] }) => {
  const [papers, setPapers] = useState(initialPapers);
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [activePaperId, setActivePaperId] = useState(initialPapers[0]?.id ?? "");
  const [paperMap, setPaperMap] = useState<Record<string, PaperDetails>>({});
  const [summaryMap, setSummaryMap] = useState<Record<string, PaperSummary>>({});
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [selection, setSelection] = useState<{
    text: string;
    top: number;
    left: number;
  } | null>(null);
  const [readerError, setReaderError] = useState<string | null>(null);
  const [isSearching, startSearchTransition] = useTransition();
  const speech = useSpeech();

  useEffect(() => setHighlights(readHighlights()), []);

  useEffect(() => {
    window.localStorage.setItem(storageKey, JSON.stringify(highlights));
  }, [highlights]);

  useEffect(() => {
    if (!activePaperId || paperMap[activePaperId]) {
      return;
    }

    const controller = new AbortController();

    void (async () => {
      try {
        const response = await fetch(`/api/papers/${encodeURIComponent(activePaperId)}`, {
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error("Paper reader failed to load.");
        }

        const data = await response.json();
        setPaperMap((current) => ({ ...current, [activePaperId]: data.paper }));
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }

        setReaderError(error instanceof Error ? error.message : "Paper load failed.");
      }
    })();

    return () => controller.abort();
  }, [activePaperId, paperMap]);

  useEffect(() => {
    const paper = paperMap[activePaperId];

    if (!activePaperId || !paper || summaryMap[activePaperId]) {
      return;
    }

    const controller = new AbortController();

    void (async () => {
      try {
        const response = await fetch("/api/summary", {
          method: "POST",
          signal: controller.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(paper),
        });

        if (!response.ok) {
          throw new Error("Summary generation failed.");
        }

        const data = await response.json();
        setSummaryMap((current) => ({ ...current, [activePaperId]: data.summary }));
      } catch {
        if (!controller.signal.aborted) {
          setSummaryMap((current) => ({
            ...current,
            [activePaperId]: {
              oneLiner: paper.abstract,
              bullets: [paper.abstract],
              whyItMatters: "Use the abstract as the fallback brief for now.",
              audioScript: `${paper.title}. ${paper.abstract}`,
              source: "fallback",
            },
          }));
        }
      }
    })();

    return () => controller.abort();
  }, [activePaperId, paperMap, summaryMap]);

  const activePaper =
    papers.find((paper) => paper.id === activePaperId) ??
    initialPapers.find((paper) => paper.id === activePaperId) ??
    papers[0] ??
    initialPapers[0];

  const detail = activePaper ? paperMap[activePaper.id] ?? null : null;
  const summary = activePaper ? summaryMap[activePaper.id] ?? null : null;
  const paperHighlights = useMemo(
    () => highlights.filter((highlight) => highlight.paperId === activePaper?.id),
    [activePaper?.id, highlights],
  );

  const handleSearch = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    try {
      const response = await fetch(
        deferredQuery.trim()
          ? `/api/papers?q=${encodeURIComponent(deferredQuery.trim())}`
          : "/api/papers",
      );

      if (!response.ok) {
        throw new Error("Search failed.");
      }

      const data = await response.json();

      startSearchTransition(() => {
        setPapers(data.papers);
        setActivePaperId(data.papers[0]?.id ?? "");
        setSelection(null);
        setReaderError(null);
      });
    } catch (error) {
      setReaderError(error instanceof Error ? error.message : "Search failed.");
    }
  };

  const saveHighlight = () => {
    if (!selection?.text || !activePaper) {
      return;
    }

    const nextHighlight = {
      id: crypto.randomUUID(),
      paperId: activePaper.id,
      title: activePaper.title,
      text: selection.text,
      createdAt: new Date().toISOString(),
    };

    setHighlights((current) => [nextHighlight, ...current].slice(0, 80));
    setSelection(null);
    window.getSelection()?.removeAllRanges();
  };

  return (
    <div className={styles.shell}>
      <header className={styles.topbar}>
        <div className={styles.brand}>
          <span className={styles.brandTitle}>Margin</span>
          <span className={styles.eyebrow}>daily paper ritual</span>
        </div>
        <form className={styles.searchForm} onSubmit={handleSearch}>
          <input
            className={styles.searchInput}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search papers, topics, authors..."
          />
          <button className={styles.searchButton} type="submit">
            {isSearching ? "..." : "Find"}
          </button>
        </form>
        <div className={styles.metaStrip}>
          <span className={styles.metaChip}>{papers.length} papers</span>
        </div>
      </header>

      <div className={styles.workspace}>
        <aside className={styles.rail}>
          <div className={styles.railHeader}>
            <span className={styles.kicker}>
              {deferredQuery.trim() ? "search results" : "recent research"}
            </span>
            <h2 className={styles.sectionTitle}>Queue</h2>
          </div>

          <div className={styles.paperList}>
            {papers.map((paper) => (
              <button
                key={paper.id}
                className={`${styles.paperCard} ${
                  paper.id === activePaper?.id ? styles.paperCardActive : ""
                }`}
                type="button"
                onClick={() => {
                  setActivePaperId(paper.id);
                  setSelection(null);
                  speech.stop();
                }}
              >
                <span className={styles.paperMeta}>
                  {paper.categories.slice(0, 1).join(" · ")} · {niceDate(paper.publishedAt)}
                </span>
                <span className={styles.paperTitle}>{paper.title}</span>
                <span className={styles.paperAbstract}>{paper.abstract}</span>
              </button>
            ))}
          </div>
        </aside>

        <main className={styles.readerColumn}>
          {activePaper ? (
            <>
              <section className={styles.hero}>
                <span className={styles.kicker}>reading now</span>
                <h1 className={styles.heroTitle}>{activePaper.title}</h1>
                <div className={styles.heroMeta}>
                  <span>{activePaper.authors.slice(0, 3).join(", ")}</span>
                  <span>{activePaper.categories[0]}</span>
                  <span>{niceDate(activePaper.publishedAt)}</span>
                </div>
                <p className={styles.heroLead}>
                  {summary?.oneLiner ?? activePaper.abstract}
                </p>
              </section>

              {readerError ? <div className={styles.readerError}>{readerError}</div> : null}

              <PaperContent paper={detail} onSelectionChange={setSelection} />
            </>
          ) : (
            <section className={styles.hero}>
              <span className={styles.kicker}>empty queue</span>
              <h1 className={styles.heroTitle}>Search a topic to start reading.</h1>
            </section>
          )}
        </main>

        <aside className={styles.sidePanel}>
          <section className={styles.panelSection}>
            <span className={styles.kicker}>AI brief</span>
            <h2 className={styles.sectionTitle}>Briefing</h2>
            <p className={styles.summaryLead}>
              {summary?.oneLiner ?? "Generating concise summary..."}
            </p>
            <ul className={styles.bulletList}>
              {(summary?.bullets ?? ["Analyzing paper content..."]).map(
                (bullet) => (
                  <li key={bullet}>{bullet}</li>
                ),
              )}
            </ul>
          </section>

          <section className={styles.panelSection}>
            <span className={styles.kicker}>audio</span>
            <div className={styles.audioRow}>
              <button
                className={styles.toneButton}
                type="button"
                onClick={() => summary && speech.speak(summary.audioScript, "summary")}
              >
                Listen summary
              </button>
              <button
                className={styles.ghostButton}
                type="button"
                onClick={() => detail && speech.speak(detail.plainText, "paper")}
              >
                Listen paper
              </button>
              <button className={styles.ghostButton} type="button" onClick={speech.togglePause}>
                {speech.isPaused ? "Resume" : "Pause"}
              </button>
              <button className={styles.ghostButton} type="button" onClick={speech.stop}>
                Stop
              </button>
            </div>
            <p className={styles.audioMeta}>
              {speech.isSupported
                ? speech.isSpeaking
                  ? `Now speaking ${speech.mode ?? "paper"}.`
                  : "Browser voice ready."
                : "Speech synthesis unavailable in this browser."}
            </p>
          </section>

          <section className={styles.panelSection}>
            <span className={styles.kicker}>highlights</span>
            <h2 className={styles.sectionTitle}>Saved Excerpts</h2>
            <ul className={styles.highlightList}>
              {paperHighlights.length ? (
                paperHighlights.map((highlight) => (
                  <li className={styles.highlightItem} key={highlight.id}>
                    <p className={styles.highlightText}>{highlight.text}</p>
                    <p className={styles.paperMeta}>{niceDate(highlight.createdAt)}</p>
                  </li>
                ))
              ) : (
                <li className={styles.muted}>Select text to save excerpts.</li>
              )}
            </ul>
          </section>

          {activePaper ? (
            <section className={styles.panelSection}>
              <span className={styles.kicker}>source</span>
              <div className={styles.sourceLinks}>
                <a className={styles.ghostButton} href={activePaper.pdfUrl} target="_blank" rel="noreferrer">
                  PDF
                </a>
                <a className={styles.ghostButton} href={activePaper.absUrl} target="_blank" rel="noreferrer">
                  arXiv
                </a>
              </div>
            </section>
          ) : null}
        </aside>
      </div>

      {selection ? (
        <div
          className={styles.floatingAction}
          style={{ top: `${selection.top}px`, left: `${selection.left}px` }}
        >
          <button className={styles.highlightButton} type="button" onClick={saveHighlight}>
            Save highlight
          </button>
        </div>
      ) : null}

      <footer className={styles.footer}>
        Thank you to arXiv for use of its open access interoperability.
      </footer>
    </div>
  );
};
