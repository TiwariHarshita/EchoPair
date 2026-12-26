import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
import { getEmbeddingBatch } from "@/lib/rag/embeddings";
import { upsertDocuments, getPineconeIndex } from "@/lib/rag/pinecone";
import { addContext } from "@/lib/rag/chunker";
import type { PineconeRecord } from "@/types/rag";

/**
 * Synthetic "Profile" Documents
 *
 * These are hand-crafted, keyword-rich summary documents that aggregate
 * information across resume + GitHub into single high-scoring retrieval chunks.
 * They solve the "scatter problem" where key facts are split across many chunks.
 *
 * Technique: "Summary Indexing" (Anthropic / LlamaIndex best practice)
 */

const PROFILE_DOCS = [
  {
    id: "profile-projects",
    title: "Harshita's Projects Portfolio",
    content: `Harshita Tiwari has built these projects:

1. DoctorDebug — Error-monitoring platform. Tech: TypeScript, Node.js, React.js, PostgreSQL, Prisma. Full-stack platform that captures backend errors from Node.js apps and helps developers investigate them. 20+ REST API endpoints over 8 PostgreSQL data models, with a React dashboard. Groups repeat errors into incidents using 4 signals: service, route, message and stack frame. Supports 4 AI providers for root-cause analysis, with 1 published open-source npm SDK.

2. EchoPair — Voice AI agent (own project). Tech: Next.js, TypeScript, OpenAI, Pinecone, Vapi. Voice and web-chat agent that answers recruiter questions and books interviews. Average voice response time of 1.22 s (1.85 s P95), with all 14 measured replies under 2 s. 94.1% answer accuracy on a 38-question test set, with 0 hallucinations flagged by the AI judge. 6/6 test bookings confirmed on Cal.com and 3/3 prompt-injection tests blocked.

3. IntenseSync — Code-history search CLI (team project). Tech: TypeScript, Neo4j, PostgreSQL, Redis. Command-line tool that answers plain-English questions about a repository's history. Searches 3 data stores of commits, PRs, issues and files, built as a 12-package TypeScript monorepo. Gives each answer a 0-100% confidence score based on 3 weighted factors.`,
  },
  {
    id: "profile-skills-complete",
    title: "Harshita's Complete Technical Skills",
    content: `Harshita Tiwari's technical skills:

Languages: Python, C++, C, JavaScript, TypeScript, SQL
Web: React, Next.js, Node.js, Express, FastAPI, REST APIs
Data and infra: PostgreSQL, MongoDB, Redis, Neo4j, Docker, AWS, CI/CD, Git
Testing and AI: Jest, Pytest, Playwright, LLMs, RAG, AI agents
Core CS: DSA, OOP, DBMS, OS, CN, system design`,
  },
  {
    id: "profile-experience-summary",
    title: "Harshita's Work Experience and Education",
    content: `Harshita Tiwari — Full Stack Developer Intern at NullClass, a startup (Nov 2025 – Oct 2026, Remote). Available immediately.
At NullClass, Harshita developed and enhanced web application features using React.js, JavaScript and REST APIs. She reduced website latency by 20%, from 2.5 s to 2.0 s, by optimising page performance and data loading, contributing to a 15% rise in site traffic. She fixed 23 out of 30 reported bugs through testing, debugging and code reviews in an Agile team, and gave about 15 project presentations in team meetings.

Education: B.Tech in Electronics and Communication Engineering (Aug 2023 – Jun 2027). Class XII: 94.4%. Class X: 95.2%.`,
  },
  {
    id: "profile-voice-ai",
    title: "Harshita's Voice AI and Agent Experience",
    content: `Harshita Tiwari built EchoPair, a voice AI agent, as her own project with Next.js, TypeScript, OpenAI, Pinecone and Vapi. It answers recruiter questions by voice and web chat and books interviews through Cal.com. Average voice response time was 1.22 s (1.85 s P95). Her AI skills also include LLMs, RAG and AI agents, and DoctorDebug supports 4 AI providers for root-cause analysis.`,
  },
  {
    id: "profile-achievements",
    title: "Harshita's Achievements",
    content: `Harshita Tiwari's achievements:

- Solved 400+ DSA problems on LeetCode, with a maximum contest rating of 1545
- Semi-finalist, Meesho ScriptedBy{Her} 2.0 Hackathon (2026)
- Organised GDG on Campus's Hack For Good hackathon, with 3,000+ participants
- Ranked in the top 3% in JEE Main among 11+ lakh candidates`,
  },
];

async function ingestProfile() {
  console.log("📋 Starting Profile/Portfolio Document Ingestion...\n");

  await getPineconeIndex(true);

  const docContext = "This is a high-level summary document about Harshita Tiwari's skills, projects, and experience as a full-stack developer.";

  const textsToEmbed = PROFILE_DOCS.map((doc) =>
    addContext(`${doc.title}\n\n${doc.content}`, docContext)
  );

  console.log(`🧠 Embedding ${textsToEmbed.length} profile documents...`);
  const embeddings = await getEmbeddingBatch(textsToEmbed);

  const records: PineconeRecord[] = PROFILE_DOCS.map((doc, i) => ({
    id: doc.id,
    values: embeddings[i],
    metadata: {
      source: "resume",
      type: "summary",
      section: "PROFILE",
      originalContent: `${doc.title}\n\n${doc.content}`,
      personaName: "Harshita Tiwari",
    },
  }));

  await upsertDocuments(records);
  console.log(`\n✅ Profile ingestion complete — ${records.length} synthetic documents upserted.`);
  console.log("   Documents:", PROFILE_DOCS.map((d) => d.id).join(", "));
}

ingestProfile().catch((err) => {
  console.error("❌ Profile ingestion failed:", err);
  process.exit(1);
});
