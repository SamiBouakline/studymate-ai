# StudyMate AI

[![CI](https://github.com/SamiBouakline/studymate-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/SamiBouakline/studymate-ai/actions/workflows/ci.yml)

An AI study assistant for high school and university students. Pick a study mode, choose a subject and grade level, and get explanations, worked solutions, quizzes, flashcards, or summaries written for your level.

**Live demo: [studymateai-psi.vercel.app](https://studymateai-psi.vercel.app/)**

Built with Next.js, TypeScript, Tailwind CSS, and the Groq API.

## Study modes

| Mode | What it does |
|---|---|
| **Learn** | Explains a concept at your grade level, starting with the core idea and a worked example. |
| **Solve** | Walks through a problem step by step and explains why each step is valid, rather than only giving the final answer. |
| **Quiz** | Asks one question at a time, waits for your answer, then gives feedback and corrects misconceptions. |
| **Flashcards** | Generates a deck you can flip through, marking each card as known or still learning. |
| **Summarize** | Turns pasted notes into a structured study guide with a short self-check. |

## Features

- **Streaming responses.** Replies appear word by word, and a Stop button cancels generation.
- **Interactive flashcards.** The AI's output is parsed into cards with flip, previous/next, progress tracking, and keyboard arrow support.
- **Subject and grade-level selectors** that change how the AI explains things.
- **Math rendering** with KaTeX, plus Markdown tables and code blocks.
- **Multiple study sessions** with history, saved in your browser's local storage.
- **Responsive layout** with a slide-out sidebar on small screens.
- **Abuse protection.** Per-visitor rate limiting on the API route.

## Tech stack

| Layer | Technology |
|---|---|
| Framework | Next.js 14 (App Router), React 18, TypeScript |
| Styling | Tailwind CSS and custom CSS |
| AI | Groq API (`openai/gpt-oss-20b`) |
| Rendering | react-markdown, remark-gfm, remark-math, rehype-katex |
| Icons | lucide-react |
| Testing and CI | TypeScript tests with `tsx`, Node.js test runner, GitHub Actions |
| Hosting | Vercel |

## How it works

The browser never talks to the AI provider directly. The chat interface sends the conversation, subject, grade level, and mode to a Next.js API route (`app/api/chat/route.ts`). That route builds a system prompt for the selected mode, calls Groq with the API key read from a server-side environment variable, and streams the reply back.

### Design decisions

- **API key stays on the server.** `GROQ_API_KEY` is only read in the API route and is never sent to the browser.
- **Streaming pipeline.** Groq returns server-sent events. The route parses them (`lib/sse.ts`), forwards only the text, and the client appends it as it arrives. Reasoning-only chunks from the model are skipped.
- **Cancellation.** When the user presses Stop or leaves the page, the route cancels the upstream request so tokens nobody will read are not generated.
- **Rate limiting.** `lib/rateLimit.ts` is a sliding-window limiter (20 requests per visitor per 10 minutes). It keeps counters in memory, so on serverless hosting it is a best-effort guard rather than a strict global limit. A shared store such as Redis would be the next step.
- **Input validation.** At most 30 messages per request and 8,000 characters per message. Only `role` and `content` are forwarded to the provider, and unknown mode names fall back to Learn.
- **Failure handling.** Provider rate limits, provider errors, and a connection that drops mid-reply each produce a clear message. A partial reply is kept and a retry does not duplicate the student's message.
- **Math formatting.** Language models often write equations as `\( ... \)` and `\[ ... \]`, which Markdown renderers mangle. `lib/math.ts` converts them to `$...$` and `$$...$$` before rendering and leaves code blocks untouched.
- **Structured flashcards from free text.** The flashcard prompt requests a fixed `**Q:** / **A:**` format, and `lib/flashcards.ts` parses it tolerantly (numbering, blank lines, multi-line answers, intro and closing text). If parsing finds fewer than two cards, the reply is shown as normal Markdown instead.

## Project structure

```text
studymate-ai/
├── app/
│   ├── api/chat/route.ts      # Streaming Groq endpoint, mode prompts, validation
│   ├── globals.css            # Design tokens, layout, Markdown and deck styles
│   ├── layout.tsx             # App metadata and global styles
│   └── page.tsx               # Main route
├── components/
│   ├── StudyWorkspace.tsx     # Sessions, modes, chat UI, stream reading
│   ├── FlashcardDeck.tsx      # Flip-style flashcard viewer
│   └── Markdown.tsx           # Markdown and math renderer
├── lib/
│   ├── flashcards.ts          # Parses model output into cards
│   ├── flashcardState.ts      # Flashcard navigation and progress state
│   ├── math.ts                # Normalizes math delimiters
│   ├── rateLimit.ts           # Sliding-window rate limiter
│   ├── sessionState.ts        # Session selection, updates, and deletion
│   └── sse.ts                 # Parses streamed events
├── tests/
│   ├── chat-route.test.ts     # API validation, provider failures, and streaming
│   ├── interaction-state.test.ts # Flashcard and session interaction state
│   └── lib.test.ts            # Utility unit tests
├── .github/workflows/ci.yml   # Tests, type check, and build on every push
├── .env.example
├── package.json
└── README.md
```

## Run it locally

You need Node.js 22 or newer and a free API key from the [Groq Console](https://console.groq.com/).

```bash
npm install
```

Copy `.env.example` to `.env.local` and add your key:

```env
GROQ_API_KEY=your_key_here
```

Start the development server and open [http://localhost:3000](http://localhost:3000):

```bash
npm run dev
```

## Tests and checks

```bash
npm run lint       # Next.js ESLint checks
npm test           # utility, API route, and interaction-state tests
npm run typecheck  # TypeScript, no emit
npm run build      # production build
```

The same four checks run automatically on GitHub for every push, as shown by the badge at the top of this file. The test suite covers math and flashcard parsing, rate limiting, streamed provider responses, API request validation, flashcard navigation/progress, and session updates/deletion.

## Deploy your own copy

1. Fork or clone this repository to your GitHub account.
2. In [Vercel](https://vercel.com/), choose **Add New → Project** and import the repository.
3. Under **Environment Variables**, add `GROQ_API_KEY` with your own key.
4. Deploy. After changing environment variables later, redeploy for them to take effect.

Never commit a real API key. `.env.local` is excluded by `.gitignore`.

## Known limitations

- Chat history lives in your browser's local storage, so it is not synced across devices and clears if you clear site data.
- Rate limiting is per server instance, not global.
- Dependency versions are declared in `package.json`; a committed lockfile is still a recommended follow-up for fully reproducible installs.
- Quizzes are conducted as a conversation, not as scored interactive cards.
- AI-generated answers can be wrong. Check important academic information against your course materials.

## Ideas for next steps

- Scored quiz mode with multiple-choice cards.
- Spaced repetition for flashcard decks.
- Uploading notes or PDFs to summarize.
- User accounts with synced study history.
- Shared rate-limit store and usage analytics.

## License

MIT. See `LICENSE`.
