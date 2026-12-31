# StudyMate AI — Architecture

## Request lifecycle

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as Next.js API route
  participant P as Groq API
  B->>A: POST mode, subject, level, conversation
  A->>A: Validate and normalize request
  A->>A: Build mode-specific system prompt
  A->>P: Server-side streaming request
  P-->>A: Server-sent event chunks
  A-->>B: Stream normalized text chunks
  B->>B: Render Markdown and math
  B->>A: Abort when user presses Stop or leaves
  A->>P: Cancel upstream request
```

## Responsibilities

- `app/api/chat/route.ts`: request validation, mode prompt selection, provider invocation, streaming response, and cancellation propagation.
- `components/StudyWorkspace.tsx`: study-session UI, mode selection, conversation state, stream consumption, and stop behavior.
- `components/FlashcardDeck.tsx`: interactive deck navigation and progress.
- `components/Markdown.tsx`: Markdown and mathematical notation rendering.
- `lib/sse.ts`: parses provider server-sent events and extracts displayable text.
- `lib/math.ts`: normalizes math delimiters while preserving code blocks.
- `lib/flashcards.ts`: parses the requested question/answer format into interactive cards.
- `lib/rateLimit.ts`: best-effort in-memory sliding-window request limiter.

## Trust boundaries

The browser calls the application's API route; it does not receive the Groq API key. The API route reads `GROQ_API_KEY` from the server environment and sends validated conversation content to the external provider. Do not commit provider credentials or expose them through public environment variables.

## Streaming and cancellation

The route converts upstream server-sent events into a text stream for the browser. Client cancellation is propagated to the upstream request so generation can stop when the result is no longer needed. Provider errors and interrupted streams are handled separately from successful completion.

## Persistence and limits

Conversation history is stored in browser local storage, not a server database. The rate limiter stores counters in process memory, so it is a best-effort per-instance guard rather than a globally consistent limit across serverless instances. Quiz mode is conversational rather than a scored assessment. Model output can be incorrect and should be checked against course material.
