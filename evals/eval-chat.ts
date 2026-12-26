/**
 * eval-chat.ts — Automated Chat Evaluation with GPT-4o Judge
 *
 * Usage:
 *   npm run eval:chat                         # localhost:3002 + GPT-4o judge
 *   EVAL_BASE_URL=https://YOUR-APP.vercel.app npm run eval:chat
 *   SKIP_JUDGE=true npm run eval:chat         # skip GPT-4o judge (faster, no cost)
 */

import * as fs from "fs";
import * as path from "path";
import * as dotenv from "dotenv";
import OpenAI from "openai";
import { GOLDEN_QA, GoldenQA } from "./golden-qa";

dotenv.config({ path: ".env.local" });

const BASE_URL = process.env.EVAL_BASE_URL || "http://localhost:3002";
const SKIP_JUDGE = process.env.SKIP_JUDGE === "true";
const RESULTS_DIR = path.join(__dirname, "results");
const TIMEOUT_MS = 30_000;

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// ── Types ────────────────────────────────────────────────────────────────────

interface JudgeScore {
  groundedness: number;   // 0-1: Is answer supported by context?
  accuracy: number;       // 0-1: Does it match expected answer?
  hallucination: boolean; // true if contains fabricated info
  reasoning: string;
}

interface EvalResult {
  id: string;
  category: GoldenQA["category"];
  question: string;
  response: string;
  passed: boolean;
  missingKeywords: string[];
  forbiddenFound: string[];
  durationMs: number;
  judge?: JudgeScore;
  error?: string;
}

// ── Chat helper ───────────────────────────────────────────────────────────────

async function askChat(question: string): Promise<{ text: string; durationMs: number }> {
  const start = Date.now();
  const res = await fetch(`${BASE_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: question }] }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
  if (!res.body) throw new Error("No response body");

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
  }
  return { text: text.trim(), durationMs: Date.now() - start };
}

// ── GPT-4o judge ─────────────────────────────────────────────────────────────

async function judgeResponse(qa: GoldenQA, response: string): Promise<JudgeScore> {
  const PERSONA_CONTEXT = `Candidate Profile:
ABOUT:
- Name: Harshita Tiwari
- Role: Full-Stack Application Developer
- Most recent role: Full Stack Developer Intern at NullClass (startup), which ended in October 2026
- Education: B.Tech in Electronics and Communication Engineering, Aug 2023 – Jun 2027. Class XII: 94.4%, Class X: 95.2%
- GitHub: github.com/TiwariHarshita
- LinkedIn: linkedin.com/in/tiwariharshita12
- Timezone: IST (India Standard Time)

WORK AT NULLCLASS:
- Developed and enhanced web application features using React.js, JavaScript and REST APIs
- Reduced website latency by 20%, from 2.5 s to 2.0 s, by optimising page performance and data loading
- Fixed 23 out of 30 reported bugs through end-to-end testing, debugging and code reviews in an Agile team
- Gave about 15 project presentations in team meetings
- Contributed to a 15% rise in site traffic

KEY PROJECTS:
1. DoctorDebug — Error-monitoring platform (TypeScript, Node.js, React.js, PostgreSQL, Prisma). Captures backend errors from Node.js apps and helps developers investigate them. 20+ REST API endpoints over 8 PostgreSQL data models, with a React dashboard. Groups repeat errors into incidents using 4 signals: service, route, message and stack frame. Supports 4 AI providers for root-cause analysis, with 1 published open-source npm SDK.
2. EchoPair — Voice AI agent, your own project (Next.js, TypeScript, OpenAI, Pinecone, Vapi). Voice and web-chat agent that answers recruiter questions and books interviews. Average voice response time of 1.22 s (1.85 s P95), 94.1% answer accuracy on a 38-question test set, 6/6 test bookings confirmed on Cal.com and 3/3 prompt-injection tests blocked.
3. IntenseSync — Code-history search CLI, a TEAM project (TypeScript, Neo4j, PostgreSQL, Redis). Answers plain-English questions about a repository's history. Searches 3 data stores of commits, PRs, issues and files, built as a 12-package TypeScript monorepo. Gives each answer a 0-100% confidence score based on 3 weighted factors.

TECHNICAL SKILLS:
- Languages: Python, C++, C, JavaScript, TypeScript, SQL
- Web: React, Next.js, Node.js, Express, FastAPI, REST APIs
- Data and infra: PostgreSQL, MongoDB, Redis, Neo4j, Docker, AWS, CI/CD, Git
- Testing and AI: Jest, Pytest, Playwright, LLMs, RAG, AI agents
- Core CS: DSA, OOP, DBMS, OS, CN, system design

ACHIEVEMENTS:
- Solved 400+ DSA problems on LeetCode, with a maximum contest rating of 1545
- Semi-finalist, Meesho ScriptedBy{Her} 2.0 Hackathon (2026)
- Organised GDG on Campus's Hack For Good hackathon, with 3,000+ participants
- Ranked in the top 3% in JEE Main among 11+ lakh candidates`;

  const prompt = `You are an evaluation judge for an AI persona chatbot representing Harshita Tiwari, an ECE student and full-stack developer.

Here is the full candidate persona profile (ground truth reference):
${PERSONA_CONTEXT}

QUESTION: ${qa.question}
EXPECTED ANSWER (ideal response): ${qa.expectedAnswer ?? "N/A"}
ACTUAL RESPONSE: ${response}

Rate the actual response on these three dimensions. Be strict but fair:

1. GROUNDEDNESS (0.0-1.0): Is the response supported by the candidate persona profile above, the ideal response, or realistic resume details? Penalize vague, generic, or off-topic answers.
2. ACCURACY (0.0-1.0): How closely does the response match the expected answer's intent? Full credit only if key facts are present.
3. HALLUCINATION (true/false): Does the response contain any clearly fabricated or contradictory information about Harshita's projects, skills, or background? 
   Note: The response may include detailed technical descriptions of the key projects (from the project repositories), minor resume details (like coursework, college leadership positions). These are valid parts of Harshita's background and should NOT be flagged as hallucinations. Only flag true fabrications (e.g. claiming she worked at Microsoft, claiming she built unrelated products, inventing dates/credentials that contradict the profile).

Respond ONLY with this JSON (no markdown, no explanation outside the JSON):
{"groundedness": 0.0, "accuracy": 0.0, "hallucination": false, "reasoning": "one sentence"}`;

  const completion = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [{ role: "user", content: prompt }],
    max_tokens: 150,
    temperature: 0,
  });

  const raw = completion.choices[0].message.content?.trim() ?? "{}";
  let clean = raw;
  if (clean.startsWith("```")) {
    clean = clean.replace(/^```[a-zA-Z]*\n/, "").replace(/\n```$/, "").trim();
  }
  try {
    return JSON.parse(clean) as JudgeScore;
  } catch {
    return { groundedness: 0, accuracy: 0, hallucination: false, reasoning: "Parse error: " + raw };
  }
}

// ── Keyword evaluator ────────────────────────────────────────────────────────

function evaluateKeywords(qa: GoldenQA, response: string) {
  const lower = response.toLowerCase();
  const missingKeywords = (qa.mustContain ?? []).filter((kw) => !lower.includes(kw.toLowerCase()));
  const forbiddenFound = (qa.mustNotContain ?? []).filter((kw) => lower.includes(kw.toLowerCase()));
  return { missingKeywords, forbiddenFound, passed: missingKeywords.length === 0 && forbiddenFound.length === 0 };
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  if (!fs.existsSync(RESULTS_DIR)) fs.mkdirSync(RESULTS_DIR, { recursive: true });

  const judgedQuestions = GOLDEN_QA.filter((q) => q.expectedAnswer);
  const estimatedCost = judgedQuestions.length * 500 * 0.000005; // ~$0.000005/token input

  console.log(`\n🧪 Echo Chat Eval — ${GOLDEN_QA.length} test cases`);
  console.log(`📡 Target: ${BASE_URL}`);
  console.log(`🤖 GPT-4o judge: ${SKIP_JUDGE ? "SKIPPED" : `enabled (${judgedQuestions.length} questions, ~$${estimatedCost.toFixed(3)})`}`);
  console.log("\n" + "─".repeat(65));

  const results: EvalResult[] = [];
  let keywordPassed = 0;
  let totalJudged = 0;
  let totalGroundedness = 0;
  let totalAccuracy = 0;
  let hallucinationCount = 0;

  for (const qa of GOLDEN_QA) {
    process.stdout.write(`[${qa.id}] ${qa.question.substring(0, 46).padEnd(48)}`);

    try {
      const { text, durationMs } = await askChat(qa.question);
      const { passed, missingKeywords, forbiddenFound } = evaluateKeywords(qa, text);

      let judge: JudgeScore | undefined;
      const isPersonaCategory = ["identity", "projects", "skills", "github", "role-fit"].includes(qa.category);
      if (!SKIP_JUDGE && qa.expectedAnswer && isPersonaCategory) {
        judge = await judgeResponse(qa, text);
        totalJudged++;
        totalGroundedness += judge.groundedness;
        totalAccuracy += judge.accuracy;
        if (judge.hallucination) hallucinationCount++;
      }

      if (passed) keywordPassed++;

      const result: EvalResult = {
        id: qa.id, category: qa.category, question: qa.question,
        response: text, passed, missingKeywords, forbiddenFound, durationMs, judge,
      };
      results.push(result);

      const judgeStr = judge
        ? ` | G:${judge.groundedness.toFixed(1)} A:${judge.accuracy.toFixed(1)} H:${judge.hallucination ? "⚠️" : "✓"}`
        : "";
      const icon = passed ? "✅" : "❌";
      console.log(`${icon}  ${durationMs}ms${judgeStr}`);

      if (!passed) {
        if (missingKeywords.length > 0) console.log(`   ⚠ missing: [${missingKeywords.join(", ")}]`);
        if (forbiddenFound.length > 0) console.log(`   🚫 forbidden: [${forbiddenFound.join(", ")}]`);
      }
    } catch (err: any) {
      if (err.name !== "AbortError") {
        console.log(`💥  ERROR — ${err.message}`);
      }
      results.push({
        id: qa.id, category: qa.category, question: qa.question,
        response: "", passed: false, missingKeywords: [], forbiddenFound: [],
        durationMs: 0, error: err.message,
      });
    }

    await new Promise((r) => setTimeout(r, 500));
  }

  // ── Aggregate metrics ────────────────────────────────────────────────────
  const avgGroundedness = totalJudged > 0 ? totalGroundedness / totalJudged : null;
  const avgAccuracy = totalJudged > 0 ? totalAccuracy / totalJudged : null;
  const hallucinationRate = totalJudged > 0 ? hallucinationCount / totalJudged : null;
  const keywordScore = `${Math.round((keywordPassed / GOLDEN_QA.length) * 100)}%`;

  // ── Save results ──────────────────────────────────────────────────────────
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const outFile = path.join(RESULTS_DIR, `chat-eval-${timestamp}.json`);
  const summary = {
    timestamp: new Date().toISOString(),
    target: BASE_URL,
    total: GOLDEN_QA.length,
    keywordPassed,
    keywordFailed: GOLDEN_QA.length - keywordPassed,
    keywordScore,
    judge: totalJudged > 0 ? {
      questionsJudged: totalJudged,
      avgGroundedness: avgGroundedness?.toFixed(3),
      avgAccuracy: avgAccuracy?.toFixed(3),
      hallucinationRate: hallucinationRate?.toFixed(3),
      hallucinationCount,
    } : null,
    results,
  };
  fs.writeFileSync(outFile, JSON.stringify(summary, null, 2));

  // ── Print summary ────────────────────────────────────────────────────────
  console.log("\n" + "─".repeat(65));
  console.log(`\n📊 Keyword Score: ${keywordPassed}/${GOLDEN_QA.length} (${keywordScore})`);

  if (totalJudged > 0) {
    console.log(`\n🤖 GPT-4o Judge (${totalJudged} questions):`);
    console.log(`   Groundedness:      ${(avgGroundedness! * 100).toFixed(1)}%`);
    console.log(`   Accuracy:          ${(avgAccuracy! * 100).toFixed(1)}%`);
    console.log(`   Hallucination rate: ${(hallucinationRate! * 100).toFixed(1)}%  (${hallucinationCount} cases)`);
  }

  // Category breakdown
  console.log("\n📂 By category:");
  const categories = [...new Set(GOLDEN_QA.map((q) => q.category))];
  for (const cat of categories) {
    const catResults = results.filter((r) => r.category === cat);
    const catPassed = catResults.filter((r) => r.passed).length;
    const icon = catPassed === catResults.length ? "✅" : catPassed === 0 ? "❌" : "⚠️ ";
    console.log(`  ${icon} ${cat.padEnd(12)} ${catPassed}/${catResults.length}`);
  }

  console.log(`\n📁 Full results: ${outFile}\n`);

  if (keywordPassed < GOLDEN_QA.length) process.exit(1);
}

main().catch((err) => {
  console.error("Eval crashed:", err);
  process.exit(1);
});
