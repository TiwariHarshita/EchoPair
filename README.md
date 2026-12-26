# EchoPair
 
An AI representative that answers recruiters' questions about Harshita Tiwari's experience, skills and projects, and lets them book an interview.
 
**Live demo: [echopair-gray.vercel.app](https://echopair-gray.vercel.app)**
 
![EchoPair chat answering the question What is DoctorDebug](echopair-chat.png)

Try asking:
 
- "What is DoctorDebug?"
- "What database does it use?"
- "What did you improve at NullClass?"
 
## Features
 
- **Answers from real data:** replies draw on a resume and public GitHub repositories, not only the model's memory.
- **Follow-up questions:** "What database does it use?" is rewritten as a full question before searching.
- **Interview booking:** visitors pick an open slot from a Cal.com calendar inside the chat.
- **Voice calls:** a Vapi assistant uses the same knowledge base and can book meetings. It needs the setup in step 5.
- **Abuse protection:** prompt-injection filtering, rate limits per visitor, and an authenticated voice webhook.
- **Fallback search:** if Pinecone is unavailable, answers use a small local copy of the key facts.
 
## How it works
 
```mermaid
flowchart LR
    subgraph Setup["Loaded once"]
        Data["Resume and GitHub repos"] --> Embed["Pinecone embeddings"]
    end
    Embed --> DB[("Pinecone index")]
 
    Chat["Web chat"] --> API["Chat API"]
    API --> DB
    API --> Gemini["Gemini Flash-Lite"]
    Chat --> Booking["Booking API"]
 
    Voice["Voice call"] --> Vapi["Vapi assistant"]
    Vapi --> Hook["Voice webhook"]
    Hook --> DB
    Hook --> Cal["Cal.com"]
    Booking --> Cal
```
 
## Tech stack
 
| Part | Technology |
|---|---|
| App | Next.js 15, React 19, TypeScript |
| Chat model | Gemini 3.5 Flash-Lite |
| Search | Pinecone with `llama-text-embed-v2` embeddings |
| Voice | Vapi, Deepgram Nova-3, ElevenLabs, GPT-4o mini |
| Booking | Cal.com API v2 |
| Rate limits | Upstash Redis |
| Hosting | Vercel |
 
## Run it locally
 
You need Node.js 20 or later, and accounts with Google AI Studio, Pinecone, GitHub, Cal.com, Upstash and Vapi.
 
**1. Install**
 
```bash
npm install
cp .env.example .env.local
```
 
**2. Fill in `.env.local`**
 
| Variable | What it is | Add to Vercel |
|---|---|---|
| `GEMINI_API_KEY` | Google AI Studio key | Yes |
| `PINECONE_API_KEY` | Pinecone key | Yes |
| `PINECONE_INDEX_NAME` | Index name. The code adds `-free` to it | Yes |
| `UPSTASH_REDIS_REST_URL` | Upstash REST URL, starting with `https://` | Yes |
| `UPSTASH_REDIS_REST_TOKEN` | Upstash REST token | Yes |
| `CALCOM_API_KEY` | Cal.com API key | Yes |
| `CALCOM_EVENT_TYPE_ID` | Numeric ID of the Cal.com link | Yes |
| `NEXT_PUBLIC_CALCOM_URL` | Public booking page | Yes |
| `VAPI_WEBHOOK_SECRET` | Random secret shared with Vapi | Yes |
| `NEXT_PUBLIC_VAPI_PUBLIC_KEY` | Vapi public key | Yes |
| `NEXT_PUBLIC_VAPI_ASSISTANT_ID` | Printed by `npm run setup:vapi` | Yes |
| `VAPI_API_KEY` | Vapi private key | No |
| `VAPI_CREDENTIAL_ID` | Vapi Bearer Token credential holding the webhook secret | No |
| `APP_URL` | The live site address | No |
| `GITHUB_TOKEN` | GitHub token for reading public repos | No |
| `GITHUB_USERNAME` | Account whose repos are loaded | No |
| `FORKED_REPOS` | Forks, separated by commas, so only the owner's commits are used | No |
 
**3. Load the data**
 
Place the resume in the project folder as `Harshita_Tiwari_Resume.pdf`. Git ignores this file because it contains contact details. Then run:
 
```bash
npm run ingest:all
npm run test:rag
```
 
**4. Start the site**
 
```bash
npm run dev
```
 
Open http://localhost:3000. Voice calls need the site to be deployed first.
 
**5. Deploy and turn on voice**
 
1. Import the project into Vercel with the **Next.js** framework preset, and add the variables marked "Yes" above.
2. Deploy, then set `APP_URL` in `.env.local` to the live address.
3. Run `npm run setup:vapi` to create the assistant and its tools.
4. Save the IDs it prints in `.env.local`, add `NEXT_PUBLIC_VAPI_ASSISTANT_ID` to Vercel, and redeploy.
 
## Project structure
 
```
src/app/          Pages and API routes (chat, booking, voice webhook)
src/components/   Chat window, calendar picker, voice button
src/lib/persona/  Profile, prompt and injection filter
src/lib/rag/      Embeddings, search and fallback data
src/lib/calendar/ Cal.com client
scripts/          Data loading and Vapi setup
evals/            Test questions and evaluation scripts
```
 
## Results
 
These were measured on the original build, which used OpenAI models for chat and search. They have not been re-run on this version.
 
| Metric | Result |
|---|---|
| Average voice response time | 1.22 s (1.85 s P95, 14 replies) |
| Answer accuracy | 94.1% on 38 questions |
| Test bookings confirmed | 6 of 6 |
| Prompt-injection tests blocked | 3 of 3 |
 
## Limitations
 
- Answers are written by AI and can be wrong.
- Chat uses Gemini's free tier, so it can pause when busy. Google may use the messages to improve its products.
- The injection filter catches common attacks, not all of them.

 
