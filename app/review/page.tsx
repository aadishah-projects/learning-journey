"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import FlashcardDeckManager from "@/components/review/FlashcardDeckManager";
import ReviewSession from "@/components/review/ReviewSession";
import { getFlashcards, KEYS, setFlashcards } from "@/lib/storage";
import type { Flashcard } from "@/lib/types";
import { BrandArt } from "@/components/BrandAssets";

export default function ReviewPage() {
  const searchParams = useSearchParams();
  const subjectFilterLocked = Boolean(searchParams.get("subject"));
  const [mounted, setMounted] = useState(false);
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [nowMs, setNowMs] = useState(0);
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [mode, setMode] = useState<"deck" | "session">("deck");
  const [sessionQueue, setSessionQueue] = useState<Flashcard[]>([]);

  useEffect(() => {
    setSubjectFilter(searchParams.get("subject") || "all");
  }, [searchParams]);

  const refreshFromStorage = useCallback(() => {
    setCards(getFlashcards());
    setNowMs(Date.now());
  }, []);

  useEffect(() => {
    setMounted(true);
    refreshFromStorage();

    const handleHydrated = () => {
      refreshFromStorage();
    };

    const handleDataUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ key?: string }>).detail;
      if (!detail?.key || detail.key === KEYS.SRS_FLASHCARDS) {
        refreshFromStorage();
      }
    };

    window.addEventListener("learning-storage-hydrated", handleHydrated);
    window.addEventListener("learning-data-updated", handleDataUpdated);

    return () => {
      window.removeEventListener("learning-storage-hydrated", handleHydrated);
      window.removeEventListener("learning-data-updated", handleDataUpdated);
    };
  }, [refreshFromStorage]);

  const handleStartSession = (dueCards: Flashcard[]) => {
    if (dueCards.length === 0) return;
    setSessionQueue(dueCards);
    setMode("session");
  };

  const handleUpdateCard = useCallback((updated: Flashcard) => {
    const latest = getFlashcards();
    const exists = latest.some((c) => c.id === updated.id);
    const next = exists
      ? latest.map((c) => (c.id === updated.id ? updated : c))
      : [updated, ...latest];
    setFlashcards(next);
    setCards(next);
    setNowMs(Date.now());
  }, []);

  const handleExitSession = () => {
    setMode("deck");
    setSessionQueue([]);
    refreshFromStorage();
  };

  if (!mounted) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="surface-card h-40 animate-pulse rounded-2xl" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="surface-card h-28 animate-pulse rounded-2xl"
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl">
      {mode === "deck" && <BrandArt name="flashcards" className="mb-3 ml-auto hidden w-28 sm:block" />}
      {mode === "session" ? (
        <ReviewSession
          initialQueue={sessionQueue}
          subjectFilter={subjectFilter}
          onUpdateCard={handleUpdateCard}
          onExit={handleExitSession}
        />
      ) : (
        <FlashcardDeckManager
          cards={cards}
          nowMs={nowMs}
          subjectFilter={subjectFilter}
          subjectFilterLocked={subjectFilterLocked}
          onSubjectFilterChange={setSubjectFilter}
          onStartSession={handleStartSession}
          onCardsChange={(nextCards) => {
            setCards(nextCards);
            setNowMs(Date.now());
          }}
        />
      )}
    </div>
  );
}
