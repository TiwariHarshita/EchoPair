import * as dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

const VAPI_API_KEY = process.env.VAPI_API_KEY;

async function updateToolUrl(toolId: string, newUrl: string) {
  const res = await fetch(`https://api.vapi.ai/tool/${toolId}`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${VAPI_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      url: newUrl,
    }),
  });

  if (!res.ok) {
    throw new Error(`Failed to update tool ${toolId}: ${res.status} ${await res.text()}`);
  }

  console.log(`✅ Updated tool ${toolId} to URL: ${newUrl}`);
}

async function main() {
  const tools = [
    { id: process.env.VAPI_TOOL_BOOK_MEETING!, name: "book_meeting" },
    { id: process.env.VAPI_TOOL_GET_CALENDAR_SLOTS!, name: "get_calendar_slots" },
    { id: process.env.VAPI_TOOL_KNOWLEDGE_LOOKUP!, name: "knowledge_lookup" }
  ];

  if (!process.env.APP_URL || tools.some((t) => !t.id)) {
    throw new Error("Set APP_URL and the three VAPI_TOOL_* IDs in .env.local first.");
  }

  for (const t of tools) {
    const newUrl = `${process.env.APP_URL}/api/vapi?tool=${t.name}`;
    await updateToolUrl(t.id, newUrl);
  }
}

main().catch(console.error);
