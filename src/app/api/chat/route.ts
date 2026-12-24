import { generateText, streamText } from "ai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { NextResponse } from "next/server";
import { detectPromptInjection, INJECTION_REFUSAL } from "@/lib/persona/security";
import { buildSystemPrompt } from "@/lib/persona/system-prompt";
import { retrieve } from "@/lib/rag/retriever";
import { isLimited } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 30;

const google = createGoogleGenerativeAI({
  apiKey: process.env.GEMINI_API_KEY,
  baseURL: process.env.GEMINI_BASE_URL || undefined,
});
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

const BUSY = "I can't answer right now. Please try again in a minute.";

type Turn = { role: "user" | "assistant"; content: string };

/** Turns "what database did it use?" into a question that makes sense on its own. */
async function standaloneQuestion(turns: Turn[]): Promise<string> {
  const last = turns[turns.length - 1].content;
  if (turns.length === 1) return last;
  try {
    const { text } = await generateText({
      model: google(MODEL),
      system:
        "Rewrite the final user message as one self-contained search question. Replace words like it or that with what they refer to. Do not answer it. Return only the question.",
      prompt: turns.slice(-6).map((t) => `${t.role}: ${t.content.slice(0, 600)}`).join("\n"),
      maxOutputTokens: 500,
      temperature: 0,
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(5000),
    });
    return text.trim() || last;
  } catch {
    // Fall back to the last two questions, which usually include the project name
    return turns.filter((t) => t.role === "user").slice(-2).map((t) => t.content).join("\n");
  }
}

export async function POST(req: Request) {
  try {
    if (!process.env.GEMINI_API_KEY) {
      console.error("GEMINI_API_KEY is missing from .env.local");
      return NextResponse.json({ error: "The chat is not set up yet." }, { status: 500 });
    }

    if (await isLimited(req, "chat")) {
      return NextResponse.json({ error: "Message limit reached. Please try again later." }, { status: 429 });
    }

    const body = await req.json();

    // Keep only user and assistant messages, so visitors can't send their own system message
    const turns: Turn[] = (Array.isArray(body?.messages) ? body.messages : [])
      .filter((m: any) => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string" && m.content.trim())
      .slice(-12)
      .map((m: any) => ({ role: m.role, content: m.content.slice(0, 4000) }));

    const last = turns[turns.length - 1];
    if (!last || last.role !== "user") {
      return NextResponse.json({ error: "No question provided" }, { status: 400 });
    }

    if (detectPromptInjection(last.content).blocked) {
      return new Response(INJECTION_REFUSAL, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
    }

    const { context } = await retrieve(await standaloneQuestion(turns));

    const result = streamText({
      model: google(MODEL),
      system: buildSystemPrompt(context),
      messages: turns,
      maxOutputTokens: 1500,
      temperature: 0.1,
      abortSignal: AbortSignal.timeout(25_000),
      onError: ({ error }) => console.error("[/api/chat] Gemini error:", error),
    });

    // Errors such as a used-up quota would otherwise show as an empty reply
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        let sent = false;
        try {
          for await (const text of result.textStream) {
            if (text) sent = true;
            controller.enqueue(encoder.encode(text));
          }
        } catch (error) {
          console.error("[/api/chat] Gemini stream failed:", error);
        }
        if (!sent) controller.enqueue(encoder.encode(BUSY));
        controller.close();
      },
    });
    return new Response(stream, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
  } catch (error) {
    console.error("[/api/chat] Error:", error);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}

// Preflight CORS for potential cross-origin chat widget usage
export async function OPTIONS() {
  return new Response(null, {
    status: 200,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}
