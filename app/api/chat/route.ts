import { NextRequest, NextResponse } from "next/server";
import { createRateLimiter } from "@/lib/rateLimit";
import { parseSseLine } from "@/lib/sse";

export const runtime = "nodejs";
export const maxDuration = 60;

const MODEL = "openai/gpt-oss-20b";
const MAX_MESSAGES = 30;
const MAX_MESSAGE_CHARS = 8000;
const MAX_TOTAL_MESSAGE_CHARS = 48_000;
const MAX_REQUEST_BYTES = 96 * 1024;
const INTERRUPTED = "\n\n*The response was interrupted. Please try again.*";

// 20 requests per visitor per 10 minutes. Best effort on serverless; see lib/rateLimit.ts.
const limiter = createRateLimiter(20, 10 * 60 * 1000);

type ChatMessage = { role: "user" | "assistant"; content: string };

const MODES: Record<string, string> = {
  tutor: "Act as a patient, rigorous personal tutor. Explain ideas clearly, use examples, and check for understanding. Do not jump straight to a final answer when guided learning would be better.",
  solve: "Help solve the student's problem step by step. State the relevant principle, show the reasoning, and explain why each step is valid. If information is missing, ask a focused question.",
  quiz: "Act as an interactive examiner. Ask one question at a time, wait for the student's response, then grade it with constructive feedback and explain any misconception. Do not reveal the answer before the student tries.",
  flashcards: "Create useful active-recall flashcards. Output ONLY the cards, with no introduction and no closing remarks. Use exactly this format for every card, with one blank line between cards:\n\n**Q:** the question\n**A:** a concise answer\n\nMake 8 to 12 cards unless the student asks for a different number. Focus on understanding, not trivia.",
  summarize: "Create a structured, accurate study summary with key concepts, definitions, relationships, and a short self-check at the end."
};

function clientKey(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const ip = forwarded ? forwarded.split(",")[0].trim() : request.headers.get("x-real-ip");
  return ip || "unknown";
}

class PayloadTooLargeError extends Error {}

async function readBoundedJson(request: NextRequest): Promise<unknown> {
  const contentLength = request.headers.get("content-length");
  if (contentLength && /^\d+$/.test(contentLength) && Number(contentLength) > MAX_REQUEST_BYTES) {
    throw new PayloadTooLargeError();
  }

  const reader = request.body?.getReader();
  if (!reader) throw new Error("Missing request body");

  const decoder = new TextDecoder();
  let text = "";
  let bytesRead = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytesRead += value.byteLength;
      if (bytesRead > MAX_REQUEST_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw new PayloadTooLargeError();
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  } finally {
    reader.releaseLock();
  }
  return JSON.parse(text);
}

function promptValue(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim()
    ? value.trim().slice(0, 80)
    : fallback;
}

function errorResponse(message: string, status: number, headers?: Record<string, string>) {
  return NextResponse.json({ error: message }, { status, headers });
}

export async function POST(request: NextRequest) {
  try {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) return errorResponse("The AI service is not configured yet. Add GROQ_API_KEY to your Vercel environment variables.", 503);

    const limit = limiter(clientKey(request));
    if (!limit.allowed) {
      return errorResponse(
        `You are sending requests quickly. Please wait about ${limit.retryAfterSec} seconds and try again.`,
        429,
        { "Retry-After": String(limit.retryAfterSec) }
      );
    }

    let parsedBody: unknown;
    try {
      parsedBody = await readBoundedJson(request);
    } catch (error) {
      if (error instanceof PayloadTooLargeError) {
        return errorResponse("The request is too large. Shorten the conversation and try again.", 413);
      }
      return errorResponse("The request could not be read. Please try again.", 400);
    }
    if (!parsedBody || typeof parsedBody !== "object" || Array.isArray(parsedBody)) {
      return errorResponse("Please send a valid JSON conversation request.", 400);
    }

    const body = parsedBody as { messages?: unknown; subject?: unknown; level?: unknown; mode?: unknown };
    const { messages, subject, level, mode } = body;

    if (!Array.isArray(messages) || messages.length === 0 || messages.length > MAX_MESSAGES) {
      return errorResponse(`Please send a valid conversation (up to ${MAX_MESSAGES} messages).`, 400);
    }
    const cleanMessages: ChatMessage[] = [];
    for (const candidate of messages) {
      if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
        return errorResponse("A message is empty or too long (or uses an invalid role). Please correct it and try again.", 400);
      }
      const message = candidate as Record<string, unknown>;
      if (
        (message.role !== "user" && message.role !== "assistant") ||
        typeof message.content !== "string" ||
        message.content.trim().length === 0 ||
        message.content.length > MAX_MESSAGE_CHARS
      ) {
        return errorResponse("A message is empty or too long (or uses an invalid role). Please correct it and try again.", 400);
      }
      cleanMessages.push({ role: message.role, content: message.content });
    }
    const totalMessageChars = cleanMessages.reduce((total, message) => total + message.content.length, 0);
    if (totalMessageChars > MAX_TOTAL_MESSAGE_CHARS) {
      return errorResponse("The conversation is too long. Start a new session or remove older messages.", 413);
    }

    const modeKey = typeof mode === "string" && Object.prototype.hasOwnProperty.call(MODES, mode) ? mode : "tutor";

    const systemPrompt = `You are StudyMate AI, a supportive but intellectually honest study assistant.
Student level: ${promptValue(level, "High school")}.
Subject: ${promptValue(subject, "General")}.
Learning mode: ${modeKey}.
${MODES[modeKey]}

Teaching rules:
- Adapt explanations to the student's level without being condescending.
- Be accurate. If uncertain, say so rather than inventing facts.
- Write like a good tutor: lead with the core idea in plain language, then one worked example. Do not pad the answer or number your section headings.
- Use short paragraphs. Use a list or table only when the content really is a list or a comparison.
- Do not use emoji.
- Math formatting is strict: write inline math as $...$ and display equations as $$...$$ on their own lines. Never use \\( \\) or \\[ \\] delimiters, and never put math inside backticks.
- Define variables and include units in calculations.
- For coding, use fenced code blocks with the language specified and explain important decisions.
- Encourage the student to attempt a step before revealing a full solution when appropriate.
- Never claim to have checked work, run code, or accessed external resources unless you actually have.
- Keep the answer focused on the student's question.`;

    const upstream = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        messages: [{ role: "system", content: systemPrompt }, ...cleanMessages],
        temperature: 0.55,
        max_tokens: 2000,
        stream: true
      }),
      signal: AbortSignal.timeout(55000)
    });

    if (!upstream.ok || !upstream.body) {
      let detail: unknown = upstream.status;
      try { detail = (await upstream.json())?.error?.message || upstream.status; } catch { /* keep the status code */ }
      console.error("Groq API error:", detail);
      if (upstream.status === 429) {
        return errorResponse("The AI service is busy right now. Please try again in a minute.", 429);
      }
      return errorResponse("The AI provider could not complete that request. Please try again in a moment.", 502);
    }

    // Convert the provider's server-sent events into a plain text stream of the reply.
    const reader = upstream.body.getReader();
    const decoder = new TextDecoder();
    const encoder = new TextEncoder();
    let cancelled = false;

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let buffer = "";
        try {
          while (!cancelled) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() || "";
            for (const line of lines) {
              const text = parseSseLine(line);
              if (text) controller.enqueue(encoder.encode(text));
            }
          }
          if (!cancelled && buffer) {
            const text = parseSseLine(buffer);
            if (text) controller.enqueue(encoder.encode(text));
          }
        } catch (error) {
          if (!cancelled) {
            console.error("Stream error:", error);
            try { controller.enqueue(encoder.encode(INTERRUPTED)); } catch { /* stream already closed */ }
          }
        } finally {
          if (!cancelled) {
            try { controller.close(); } catch { /* stream already closed */ }
          }
        }
      },
      cancel() {
        // The student pressed Stop or left the page: stop paying for tokens nobody will read.
        cancelled = true;
        reader.cancel().catch(() => undefined);
      }
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Accel-Buffering": "no"
      }
    });
  } catch (error) {
    console.error("Chat route error:", error);
    return errorResponse("Something went wrong while contacting the AI. Check your connection and try again.", 500);
  }
}
