export type FlashcardProgress = {
  index: number;
  flipped: boolean;
  known: boolean[];
};

export type FlashcardProgressAction =
  | { type: "flip" }
  | { type: "move"; direction: -1 | 1 }
  | { type: "mark"; known: boolean }
  | { type: "restart" };

export function createFlashcardProgress(count: number): FlashcardProgress {
  return { index: 0, flipped: false, known: Array.from({ length: count }, () => false) };
}

export function flashcardProgressReducer(
  state: FlashcardProgress,
  action: FlashcardProgressAction
): FlashcardProgress {
  switch (action.type) {
    case "flip":
      return { ...state, flipped: !state.flipped };
    case "move":
      return {
        ...state,
        index: Math.min(Math.max(state.index + action.direction, 0), state.known.length - 1),
        flipped: false
      };
    case "mark": {
      const known = state.known.map((value, index) => index === state.index ? action.known : value);
      return {
        ...state,
        known,
        index: state.index < known.length - 1 ? state.index + 1 : state.index,
        flipped: false
      };
    }
    case "restart":
      return createFlashcardProgress(state.known.length);
  }
}
