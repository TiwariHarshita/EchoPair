/**
 * Creates (or updates) the Vapi assistant and its three tools.
 *   npm run setup:vapi
 * Needs APP_URL, VAPI_API_KEY and VAPI_CREDENTIAL_ID in .env.local.
 * If the IDs it prints are already in .env.local, it updates those instead of making new ones.
 */
import * as dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

const VAPI_API = process.env.VAPI_API_URL || "https://api.vapi.ai";

function need(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is missing from .env.local`);
  return value;
}

async function save(path: "tool" | "assistant", id: string | undefined, body: Record<string, unknown>): Promise<string> {
  const res = await fetch(`${VAPI_API}/${path}${id ? `/${id}` : ""}`, {
    method: id ? "PATCH" : "POST",
    headers: { Authorization: `Bearer ${need("VAPI_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Vapi rejected the ${path}: ${res.status} ${await res.text()}`);
  return (await res.json()).id;
}

export function buildTools(appUrl: string, credentialId: string) {
  const text = (description: string) => ({ type: "string" as const, description });
  const tool = (name: string, description: string) => ({
    name,
    description,
    method: "POST" as const,
    url: `${appUrl}/api/vapi?tool=${name}`,
    credentialId,
    timeoutSeconds: 20,
  });
  return {
    VAPI_TOOL_KNOWLEDGE_LOOKUP: {
      ...tool("knowledge_lookup", "Looks up facts about projects, skills, experience and GitHub repositories."),
      body: { type: "object" as const, properties: { query: text("A complete question that names the project or topic") }, required: ["query"] },
    },
    VAPI_TOOL_GET_CALENDAR_SLOTS: tool("get_calendar_slots", "Gets the open meeting times. Call before offering any time."),
    VAPI_TOOL_BOOK_MEETING: {
      ...tool("book_meeting", "Books a meeting. Call only after the caller has chosen a slot and confirmed their name and email."),
      body: {
        type: "object" as const,
        properties: {
          startTime: text("The exact startTime value returned by get_calendar_slots"),
          name: text("The caller's full name"),
          email: text("The caller's email, spelled back to them and confirmed"),
          notes: text("What the caller wants to discuss"),
        },
        required: ["startTime", "name", "email"],
      },
    },
  };
}

export function buildAssistant(systemPrompt: string, toolIds: string[]) {
  return {
    name: "Harshita Tiwari",
    firstMessage:
      "Hey there! I'm Harshita Tiwari's AI representative. Ask me anything about her projects, experience or skills. What would you like to know?",
    model: {
      provider: "openai" as const,
      model: "gpt-4o-mini" as const,
      temperature: 0.3,
      maxTokens: 250,
      messages: [{ role: "system" as const, content: systemPrompt }],
      toolIds,
    },
    voice: {
      provider: "11labs" as const,
      model: "eleven_turbo_v2_5" as const,
      voiceId: process.env.ELEVENLABS_VOICE_ID || "21m00Tcm4TlvDq8ikWAM",
    },
    transcriber: { provider: "deepgram" as const, model: "nova-3" as const, language: "en-IN" as const },
    maxDurationSeconds: 600, // caps the cost of a single call
  };
}

async function main() {
  const appUrl = need("APP_URL").replace(/\/+$/, "");
  if (!appUrl.startsWith("https://")) throw new Error("APP_URL must be your live address and start with https://");
  need("NEXT_PUBLIC_CALCOM_URL");
  // Imported after dotenv, because the prompt reads the booking link when it loads
  const { buildVapiSystemPrompt } = await import("../src/lib/persona/system-prompt");

  const ids: Record<string, string> = {};
  for (const [key, tool] of Object.entries(buildTools(appUrl, need("VAPI_CREDENTIAL_ID")))) {
    const existing = process.env[key]?.trim();
    ids[key] = await save("tool", existing, existing ? tool : { type: "apiRequest", ...tool });
  }

  const prompt = `${buildVapiSystemPrompt("Use the knowledge_lookup tool to get context.")}

TOOLS:
- For questions about projects, skills or experience, call knowledge_lookup before answering anything not covered above.
- Never say a meeting is booked unless book_meeting confirmed it.`;
  ids.NEXT_PUBLIC_VAPI_ASSISTANT_ID = await save(
    "assistant",
    process.env.NEXT_PUBLIC_VAPI_ASSISTANT_ID?.trim(),
    buildAssistant(prompt, Object.values(ids))
  );

  console.log("\nVapi is ready. Put these in .env.local:\n");
  for (const [key, id] of Object.entries(ids)) console.log(`${key}=${id}`);
  console.log("\nThen add NEXT_PUBLIC_VAPI_ASSISTANT_ID in Vercel and redeploy.");
}

if (process.argv[1]?.endsWith("setup-vapi.ts")) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
