"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const splitIntoChunks = (value: string) => {
  const sentences = value.split(/(?<=[.!?])\s+/).filter(Boolean);

  if (!sentences.length) {
    return [];
  }

  const chunks: string[] = [];
  let current = "";

  for (const sentence of sentences) {
    if (`${current} ${sentence}`.trim().length > 260) {
      chunks.push(current.trim());
      current = sentence;
      continue;
    }

    current = `${current} ${sentence}`.trim();
  }

  if (current.trim()) {
    chunks.push(current.trim());
  }

  return chunks;
};

export const useSpeech = () => {
  const supported =
    typeof window !== "undefined" && "speechSynthesis" in window;
  const utterancesRef = useRef<SpeechSynthesisUtterance[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [mode, setMode] = useState<"summary" | "paper" | null>(null);

  const stop = useCallback(() => {
    if (!supported) {
      return;
    }

    window.speechSynthesis.cancel();
    utterancesRef.current = [];
    setIsSpeaking(false);
    setIsPaused(false);
    setMode(null);
  }, [supported]);

  const speak = useCallback(
    (text: string, nextMode: "summary" | "paper") => {
      if (!supported || !text.trim()) {
        return;
      }

      stop();

      const chunks = splitIntoChunks(text);
      utterancesRef.current = chunks.map((chunk, index) => {
        const utterance = new SpeechSynthesisUtterance(chunk);
        utterance.rate = nextMode === "summary" ? 1.02 : 0.96;
        utterance.onstart = () => {
          setIsSpeaking(true);
          setIsPaused(false);
          setMode(nextMode);
        };
        utterance.onend = () => {
          if (index === chunks.length - 1) {
            setIsSpeaking(false);
            setIsPaused(false);
            setMode(null);
          }
        };
        return utterance;
      });

      utterancesRef.current.forEach((utterance) =>
        window.speechSynthesis.speak(utterance),
      );
    },
    [stop, supported],
  );

  const togglePause = useCallback(() => {
    if (!supported || !isSpeaking) {
      return;
    }

    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
      setIsPaused(false);
      return;
    }

    window.speechSynthesis.pause();
    setIsPaused(true);
  }, [isSpeaking, supported]);

  useEffect(() => stop, [stop]);

  return useMemo(
    () => ({
      isPaused,
      isSpeaking,
      isSupported: supported,
      mode,
      speak,
      stop,
      togglePause,
    }),
    [isPaused, isSpeaking, mode, speak, stop, supported, togglePause],
  );
};
