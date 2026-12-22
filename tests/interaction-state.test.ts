import test from "node:test";
import assert from "node:assert/strict";
import {
  createFlashcardProgress,
  flashcardProgressReducer
} from "../lib/flashcardState.ts";
import {
  findSession,
  removeSessionState,
  updateSession
} from "../lib/sessionState.ts";

test("flashcards flip between question and answer", () => {
  const initial = createFlashcardProgress(2);
  const flipped = flashcardProgressReducer(initial, { type: "flip" });
  assert.equal(flipped.flipped, true);
  assert.equal(flashcardProgressReducer(flipped, { type: "flip" }).flipped, false);
});

test("flashcard navigation moves in either direction and stays within deck bounds", () => {
  const initial = createFlashcardProgress(3);
  const second = flashcardProgressReducer(initial, { type: "move", direction: 1 });
  assert.equal(second.index, 1);
  assert.equal(flashcardProgressReducer(second, { type: "move", direction: -1 }).index, 0);
  assert.equal(flashcardProgressReducer(initial, { type: "move", direction: -1 }).index, 0);
  assert.equal(
    flashcardProgressReducer({ ...initial, index: 2 }, { type: "move", direction: 1 }).index,
    2
  );
});

test("changing cards turns the answer side back to the question", () => {
  const flipped = flashcardProgressReducer(createFlashcardProgress(2), { type: "flip" });
  const moved = flashcardProgressReducer(flipped, { type: "move", direction: 1 });
  assert.equal(moved.index, 1);
  assert.equal(moved.flipped, false);
});

test("marking a flashcard known records progress and advances to the next card", () => {
  const next = flashcardProgressReducer(createFlashcardProgress(2), { type: "mark", known: true });
  assert.deepEqual(next.known, [true, false]);
  assert.equal(next.index, 1);
});

test("marking the last flashcard keeps the index and completes the deck", () => {
  const last = { ...createFlashcardProgress(2), index: 1, known: [true, false] };
  const finished = flashcardProgressReducer(last, { type: "mark", known: true });
  assert.deepEqual(finished.known, [true, true]);
  assert.equal(finished.index, 1);
  assert.equal(finished.known.every(Boolean), true);
});

test("restarting a deck clears known progress and returns to the first question", () => {
  const progressed = {
    index: 1,
    flipped: true,
    known: [true, true, false]
  };
  assert.deepEqual(
    flashcardProgressReducer(progressed, { type: "restart" }),
    createFlashcardProgress(3)
  );
});

const sessions = [
  { id: "one", title: "First", mode: "tutor", updatedAt: 1 },
  { id: "two", title: "Second", mode: "quiz", updatedAt: 2 }
];

test("updating a session changes only the selected session and refreshes its timestamp", () => {
  const updated = updateSession(sessions, "two", { mode: "flashcards" }, 99);
  assert.equal(updated[0].mode, "tutor");
  assert.equal(updated[0].updatedAt, 1);
  assert.equal(updated[1].mode, "flashcards");
  assert.equal(updated[1].updatedAt, 99);
});

test("finding a session returns the matching session or undefined", () => {
  assert.equal(findSession(sessions, "one")?.title, "First");
  assert.equal(findSession(sessions, "missing"), undefined);
});

test("deleting an inactive session preserves the active session", () => {
  const result = removeSessionState(sessions, "two", "one");
  assert.deepEqual(result.sessions.map(session => session.id), ["one"]);
  assert.equal(result.activeId, "one");
});

test("deleting the active session selects the first remaining session", () => {
  const result = removeSessionState(sessions, "one", "one");
  assert.deepEqual(result.sessions.map(session => session.id), ["two"]);
  assert.equal(result.activeId, "two");
});

test("deleting the final session returns an empty active id for the UI to replace", () => {
  const result = removeSessionState([sessions[0]], "one", "one");
  assert.deepEqual(result.sessions, []);
  assert.equal(result.activeId, "");
});
