import * as dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

async function getTool(toolId: string) {
  const res = await fetch(`https://api.vapi.ai/tool/${toolId}`, {
    headers: {
      Authorization: `Bearer ${process.env.VAPI_API_KEY}`,
      "Content-Type": "application/json",
    },
  });
  return res.json();
}

async function main() {
  const toolIds = [
    process.env.VAPI_TOOL_BOOK_MEETING!,
    process.env.VAPI_TOOL_GET_CALENDAR_SLOTS!,
    process.env.VAPI_TOOL_KNOWLEDGE_LOOKUP!
  ];

  for (const id of toolIds) {
    console.log(`\n=== Tool ${id} ===`);
    const tool = await getTool(id);
    console.log(JSON.stringify(tool, null, 2));
  }
}

main().catch(console.error);
