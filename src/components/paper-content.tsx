"use client";

import { useRef } from "react";
import type { PaperDetails } from "@/lib/arxiv";
import styles from "./paper-content.module.css";

export const PaperContent = ({
  paper,
  onSelectionChange,
}: {
  paper: PaperDetails | null;
  onSelectionChange: (selection: {
    text: string;
    top: number;
    left: number;
  } | null) => void;
}) => {
  const frameRef = useRef<HTMLDivElement>(null);

  const handleSelection = () => {
    const selection = window.getSelection();
    const text = selection?.toString().trim() ?? "";

    if (!selection || !text || !frameRef.current || selection.rangeCount === 0) {
      onSelectionChange(null);
      return;
    }

    const range = selection.getRangeAt(0);

    if (!frameRef.current.contains(range.commonAncestorContainer)) {
      onSelectionChange(null);
      return;
    }

    const rect = range.getBoundingClientRect();

    onSelectionChange({
      text,
      top: rect.bottom + 12,
      left: rect.left + rect.width / 2,
    });
  };

  if (!paper) {
    return (
      <div className={styles.frame}>
        <div className={styles.empty}>Loading paper...</div>
      </div>
    );
  }

  return (
    <div className={styles.frame} ref={frameRef} onMouseUp={handleSelection}>
      {!paper.htmlAvailable ? (
        <div className={styles.notice}>
          HTML not available for this paper yet. Showing a clean abstract-first
          fallback.
        </div>
      ) : null}
      <article
        className={styles.article}
        dangerouslySetInnerHTML={{ __html: paper.articleHtml }}
      />
    </div>
  );
};
