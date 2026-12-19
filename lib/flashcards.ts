export type Flashcard = { question: string; answer: string };

type State = { q: string[]; a: string[]; part: "none" | "q" | "a" };

// Matches "Q:", "Q1:", "Question:", "Front:" with optional list or heading markers.
const QUESTION = /^\s*(?:[-*\u2022]\s+|\d+[.)]\s+|#{1,6}\s+)?(?:Q(?:uestion)?|Front)\s*\d*\s*[:\uFF1A]\s*(.*)$/i;
const ANSWER = /^\s*(?:[-*\u2022]\s+|\d+[.)]\s+|#{1,6}\s+)?(?:A(?:nswer)?|Back)\s*[:\uFF1A]\s*(.*)$/i;
const RULE = /^\s*[-_*]{3,}\s*$/;

function flush(state: State, cards: Flashcard[]) {
  const question = state.q.join("\n").trim();
  const answer = state.a.join("\n").trim();
  if (question && answer) cards.push({ question, answer });
  state.q = [];
  state.a = [];
  state.part = "none";
}

/**
 * Turn the model's flashcard output into structured cards. The system prompt
 * asks for "**Q:** ... **A:** ..." pairs. Text outside the pairs, such as an
 * introduction or closing remark, is ignored. Returns an empty list when the
 * text does not contain cards, so callers can fall back to plain Markdown.
 */
export function parseFlashcards(text: string): Flashcard[] {
  const cards: Flashcard[] = [];
  const state: State = { q: [], a: [], part: "none" };

  for (const raw of text.split("\n")) {
    const line = raw.replace(/\*\*/g, "");
    const q = QUESTION.exec(line);
    const a = ANSWER.exec(line);

    if (q) {
      flush(state, cards);
      state.q.push(q[1]);
      state.part = "q";
    } else if (a && state.q.length > 0) {
      state.a.push(a[1]);
      state.part = "a";
    } else if (!line.trim() || RULE.test(line)) {
      // A blank line or rule closes the current block, so closing remarks are not absorbed.
      state.part = "none";
    } else if (state.part === "q") {
      state.q.push(line.trim());
    } else if (state.part === "a") {
      state.a.push(line.trim());
    }
  }
  flush(state, cards);
  return cards;
}
