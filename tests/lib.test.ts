import test from "node:test";
import assert from "node:assert/strict";
import { normalizeMath } from "../lib/math.ts";
import { parseFlashcards } from "../lib/flashcards.ts";
import { createRateLimiter } from "../lib/rateLimit.ts";
import { parseSseLine } from "../lib/sse.ts";

// ---------- normalizeMath ----------

test("normalizeMath converts \\( \\) to inline dollar math", () => {
  assert.equal(normalizeMath("Force is \\(F = ma\\) here."), "Force is $F = ma$ here.");
});

test("normalizeMath converts \\[ \\] to a display block", () => {
  const out = normalizeMath("Compute \\[ a = F/m \\] now.");
  assert.match(out, /\$\$\na = F\/m\n\$\$/);
});

test("normalizeMath leaves fenced code blocks untouched", () => {
  const code = "```js\nconst re = /\\(a\\)/;\n```";
  assert.equal(normalizeMath(code), code);
});

test("normalizeMath keeps existing dollar math as it is", () => {
  const text = "Already fine: $x^2$ and $$y=1$$";
  assert.equal(normalizeMath(text), text);
});

test("normalizeMath handles several expressions in one string", () => {
  const out = normalizeMath("\\(a\\) and \\(b\\)");
  assert.equal(out, "$a$ and $b$");
});

// ---------- parseFlashcards ----------

test("parseFlashcards reads bold Q/A pairs", () => {
  const cards = parseFlashcards("**Q:** What is an ion?\n**A:** An atom with a net charge.\n\n**Q:** What is a cation?\n**A:** A positive ion.");
  assert.deepEqual(cards, [
    { question: "What is an ion?", answer: "An atom with a net charge." },
    { question: "What is a cation?", answer: "A positive ion." }
  ]);
});

test("parseFlashcards ignores an introduction and closing remarks", () => {
  const text = "Here are your cards:\n\n**Q:** One?\n**A:** Uno.\n\n**Q:** Two?\n**A:** Dos.\n\nWant more cards?";
  const cards = parseFlashcards(text);
  assert.equal(cards.length, 2);
  assert.equal(cards[1].answer, "Dos.");
});

test("parseFlashcards supports numbering and a blank line between Q and A", () => {
  const cards = parseFlashcards("1. Q: First?\n\nA: Yes.\n2. Q: Second?\nA: No.");
  assert.equal(cards.length, 2);
  assert.equal(cards[0].question, "First?");
  assert.equal(cards[0].answer, "Yes.");
});

test("parseFlashcards keeps multi-line answers", () => {
  const cards = parseFlashcards("**Q:** List two primes.\n**A:** 2\n3\n\n**Q:** Next?\n**A:** Done.");
  assert.equal(cards[0].answer, "2\n3");
});

test("parseFlashcards drops a question that has no answer", () => {
  const cards = parseFlashcards("**Q:** Lonely?\n\n**Q:** Paired?\n**A:** Yes.");
  assert.deepEqual(cards, [{ question: "Paired?", answer: "Yes." }]);
});

test("parseFlashcards returns nothing for ordinary text", () => {
  assert.deepEqual(parseFlashcards("Newton's second law says F = ma.\n\n## Example\nA cart accelerates."), []);
});

// ---------- createRateLimiter ----------

test("rate limiter allows up to the limit then blocks", () => {
  const check = createRateLimiter(3, 1000);
  assert.equal(check("a", 0).allowed, true);
  assert.equal(check("a", 10).allowed, true);
  const third = check("a", 20);
  assert.equal(third.allowed, true);
  assert.equal(third.remaining, 0);
  const fourth = check("a", 30);
  assert.equal(fourth.allowed, false);
  assert.equal(fourth.retryAfterSec, 1);
});

test("rate limiter tracks each visitor separately", () => {
  const check = createRateLimiter(1, 1000);
  assert.equal(check("a", 0).allowed, true);
  assert.equal(check("a", 1).allowed, false);
  assert.equal(check("b", 1).allowed, true);
});

test("rate limiter lets requests through again after the window passes", () => {
  const check = createRateLimiter(1, 1000);
  assert.equal(check("a", 0).allowed, true);
  assert.equal(check("a", 999).allowed, false);
  assert.equal(check("a", 1001).allowed, true);
});

test("rate limiter reports a sensible retry delay", () => {
  const check = createRateLimiter(1, 60000);
  check("a", 0);
  assert.equal(check("a", 10000).retryAfterSec, 50);
});

// ---------- parseSseLine ----------

test("parseSseLine extracts streamed text", () => {
  assert.equal(parseSseLine('data: {"choices":[{"delta":{"content":"Hello"}}]}'), "Hello");
});

test("parseSseLine ignores the done marker, comments and blank lines", () => {
  assert.equal(parseSseLine("data: [DONE]"), "");
  assert.equal(parseSseLine(": keep-alive"), "");
  assert.equal(parseSseLine(""), "");
});

test("parseSseLine ignores chunks without content, such as reasoning-only chunks", () => {
  assert.equal(parseSseLine('data: {"choices":[{"delta":{"reasoning":"thinking"}}]}'), "");
  assert.equal(parseSseLine('data: {"choices":[{"delta":{"role":"assistant"}}]}'), "");
});

test("parseSseLine does not throw on malformed JSON", () => {
  assert.equal(parseSseLine("data: {not json"), "");
});
