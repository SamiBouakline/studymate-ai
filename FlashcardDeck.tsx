"use client";

import { useState, type KeyboardEvent } from "react";
import { Check, ChevronLeft, ChevronRight, RefreshCw, RotateCcw } from "lucide-react";
import Markdown from "@/components/Markdown";
import type { Flashcard } from "@/lib/flashcards";

export default function FlashcardDeck({ cards }: { cards: Flashcard[] }) {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [known, setKnown] = useState<boolean[]>(() => cards.map(() => false));

  const card = cards[index];
  const knownCount = known.filter(Boolean).length;
  const finished = knownCount === cards.length;

  function go(next: number) {
    setIndex(Math.min(Math.max(next, 0), cards.length - 1));
    setFlipped(false);
  }

  function mark(value: boolean) {
    setKnown(prev => prev.map((k, i) => (i === index ? value : k)));
    if (index < cards.length - 1) go(index + 1);
    else setFlipped(false);
  }

  function restart() {
    setKnown(cards.map(() => false));
    setIndex(0);
    setFlipped(false);
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "ArrowRight") { e.preventDefault(); go(index + 1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); go(index - 1); }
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

      <div className={`card-face ${flipped ? "is-answer" : ""}`} onClick={() => setFlipped(f => !f)}>
        <span className="card-side">{flipped ? "Answer" : "Question"}</span>
        <div className="card-text markdown">
          <Markdown>{flipped ? card.answer : card.question}</Markdown>
        </div>
        <span className="card-hint">Click the card or press Flip to turn it over</span>
      </div>

      <div className="deck-controls">
        <button className="deck-button" onClick={() => go(index - 1)} disabled={index === 0} aria-label="Previous card"><ChevronLeft size={16} /></button>
        <button className="deck-button deck-flip" onClick={() => setFlipped(f => !f)}><RefreshCw size={14} /> Flip</button>
        <button className="deck-button" onClick={() => go(index + 1)} disabled={index === cards.length - 1} aria-label="Next card"><ChevronRight size={16} /></button>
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
