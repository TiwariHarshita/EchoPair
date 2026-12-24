/**
 * Embeddings from Pinecone's hosted model, which is included in its free Starter plan.
 * Uses the same PINECONE_API_KEY as the index, so no extra key is needed.
 */
const EMBED_URL = `${process.env.PINECONE_API_URL || "https://api.pinecone.io"}/embed`;
const MODEL = "llama-text-embed-v2";
export const DIMENSIONS = 1024; // the default size for this model
const BATCH_SIZE = 48; // the model accepts up to 96

async function embed(texts: string[], inputType: "query" | "passage", retries: number): Promise<number[][]> {
  if (!process.env.PINECONE_API_KEY) {
    throw new Error("PINECONE_API_KEY is not set in environment variables.");
  }
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(EMBED_URL, {
      method: "POST",
      headers: {
        "Api-Key": process.env.PINECONE_API_KEY,
        "Content-Type": "application/json",
        "X-Pinecone-API-Version": "2026-10",
      },
      body: JSON.stringify({
        model: MODEL,
        parameters: { input_type: inputType, truncate: "END" },
        inputs: texts.map((text) => ({ text: text.slice(0, 8000) })),
      }),
    });
    if (res.ok) {
      const data = await res.json();
      return data.data.map((d: { values: number[] }) => d.values);
    }
    if ((res.status === 429 || res.status >= 500) && attempt < retries) {
      console.log("  ⏳ Pinecone is busy, trying again in 20 seconds...");
      await new Promise((r) => setTimeout(r, 20_000));
      continue;
    }
    throw new Error(`Pinecone embedding failed: ${res.status} ${await res.text()}`);
  }
}

/** Embeds a question for searching. */
export async function getEmbedding(text: string): Promise<number[]> {
  return (await embed([text], "query", 0))[0];
}

/** Embeds documents for storing. */
export async function getEmbeddingBatch(texts: string[]): Promise<number[][]> {
  const results: number[][] = [];
  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    results.push(...(await embed(texts.slice(i, i + BATCH_SIZE), "passage", 4)));
  }
  return results;
}
