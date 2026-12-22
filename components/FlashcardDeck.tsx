"use client";

import { useReducer, type KeyboardEvent } from "react";
import { Check, ChevronLeft, ChevronRight, RefreshCw, RotateCcw } from "lucide-react";
import Markdown from "@/components/Markdown";
import type { Flashcard } from "@/lib/flashcards";
import { createFlashcardProgress, flashcardProgressReducer } from "@/lib/flashcardState";

export default function FlashcardDeck({ cards }: { cards: Flashcard[] }) {
  const [progress, dispatch] = useReducer(
    flashcardProgressReducer,
    cards.length,
    createFlashcardProgress
  );
  const { index, flipped, known } = progress;

  const card = cards[index];
  const knownCount = known.filter(Boolean).length;
  const finished = knownCount === cards.length;

  function go(direction: -1 | 1) {
    dispatch({ type: "move", direction });
  }

  function mark(value: boolean) {
    dispatch({ type: "mark", known: value });
  }

  function restart() {
    dispatch({ type: "restart" });
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
  }

  return (
    <div className="deck" onKeyDown={onKeyDown}>
      <div className="deck-head">
        <span>Flashcards</span>
        <span>{index + 1} of {cards.length} &middot; {knownCount} known</span>
      </div>
      <div className="deck-progress" aria-hidden="true">
        <div style={{ width: `${(knownCount / cards.length) * 100}%` }} />
      </div>

      <div className={`card-face ${flipped ? "is-answer" : ""}`} onClick={() => dispatch({ type: "flip" })}>
        <span className="card-side">{flipped ? "Answer" : "Question"}</span>
        <div className="card-text markdown">
          <Markdown>{flipped ? card.answer : card.question}</Markdown>
        </div>
        <span className="card-hint">Click the card or press Flip to turn it over</span>
      </div>

      <div className="deck-controls">
        <button className="deck-button" onClick={() => go(-1)} disabled={index === 0} aria-label="Previous card"><ChevronLeft size={16} /></button>
        <button className="deck-button deck-flip" onClick={() => dispatch({ type: "flip" })}><RefreshCw size={14} /> Flip</button>
        <button className="deck-button" onClick={() => go(1)} disabled={index === cards.length - 1} aria-label="Next card"><ChevronRight size={16} /></button>
        <span className="deck-spacer" />
        <button className="deck-button" onClick={() => mark(false)}><RotateCcw size={14} /> Still learning</button>
        <button className="deck-button deck-known" onClick={() => mark(true)}><Check size={14} /> Got it</button>
      </div>

      {finished && (
        <div className="deck-done">
          <span>You marked every card as known. Nice work.</span>
          <button onClick={restart}>Start over</button>
        </div>
      )}
    </div>
  );
}
