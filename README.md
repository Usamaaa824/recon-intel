# 🕵️ Recon Intel — AI-Powered Competitor Intelligence Agent

An autonomous multi-agent system that researches competitors in real time. Give it your company and a competitor's name — it fans out 4 specialized AI agents in parallel, gathers signals from news, Reddit/HN, tech stack detection, and the Wayback Machine, then synthesizes everything into a structured intelligence brief.

---

## ✨ Features

- **Parallel Multi-Agent Architecture** — 4 agents run simultaneously via LangGraph fan-out/fan-in
- **News Intelligence** — Reads Google News RSS for press coverage, product launches, and funding news
- **Community Sentiment** — Searches Reddit and Hacker News for user complaints, praise, and competitor mentions
- **Tech Stack Detection** — Detects what technologies a competitor's website uses
- **Website Change Tracking** — Uses Wayback Machine to detect homepage and pricing page changes over time
- **LLM Synthesis** — Groq (llama-3.3-70b-versatile) compiles all findings into a structured 4-section brief
- **Real-Time Streaming UI** — Next.js frontend receives live progress updates via Server-Sent Events (SSE)
- **MCP Server Architecture** — Each data source is an independent Model Context Protocol server

---

## 🏗️ Architecture Overview

```
┌─────────────────────────────────────────────────────────┐
│                    Next.js Frontend                      │
│          (Real-time SSE streaming dashboard)             │
└────────────────────────┬────────────────────────────────┘
                         │ POST /research/stream (SSE)
┌────────────────────────▼────────────────────────────────┐
│                  FastAPI Backend (api.py)                 │
└────────────────────────┬────────────────────────────────┘
                         │
┌────────────────────────▼────────────────────────────────┐
│               LangGraph Agent Graph                      │
│                                                          │
│   orchestrator ──────────────────────────────────┐       │
│        │                                         │       │
│   ┌────┴─────────────────────┐                  │       │
│   ▼         ▼         ▼      ▼                  │       │
│ news    reddit    techstack  website             │       │
│ agent   agent      agent    agent                │       │
│   └────┬─────────────────────┘                  │       │
│        ▼ (all 4 complete)                        │       │
│    synthesizer ──► final_report ◄────────────────┘       │
└──────────────────────────────────────────────────────────┘
                         │
        ┌────────────────┼───────────────┐
        ▼                ▼               ▼
   news-mcp         reddit-mcp      wayback-mcp
   techstack-mcp
   (Node.js MCP servers, spawned as subprocesses)
```

### Project Structure

```
recon-intel/
├── api.py                  # FastAPI backend — SSE streaming endpoint
├── main.py                 # CLI entry point for running the agent directly
├── requirements.txt        # Python dependencies
├── .env                    # Your API keys (never commit this!)
├── .env.example            # Template for environment variables
│
├── agent/                  # LangGraph agent logic
│   ├── graph.py            # Graph definition (fan-out/fan-in topology)
│   ├── nodes.py            # Agent node functions
│   ├── prompts.py          # LLM synthesizer prompt
│   ├── state.py            # AgentState TypedDict
│   └── tools.py            # MCP tool wrappers (Python → Node.js subprocess)
│
├── mcp-servers/            # Independent MCP data-source servers (TypeScript)
│   ├── news-mcp/           # Google News RSS reader
│   ├── reddit-mcp/         # Reddit & Hacker News searcher
│   ├── techstack-mcp/      # Wappalyzer-style tech detection
│   └── wayback-mcp/        # Wayback Machine change detector
│
└── frontend/               # Next.js 16 + Tailwind CSS dashboard
    ├── app/                # App Router pages
    ├── components/         # React components
    └── types/              # TypeScript types
```

---

## 🚀 Getting Started

### Prerequisites

| Tool | Version | Purpose |
|------|---------|---------|
| Python | 3.11+ | Backend agent & API |
| Node.js | 18+ | MCP servers & frontend |
| npm | 9+ | Package management |

### 1. Clone the repository

```bash
git clone https://github.com/your-username/recon-intel.git
cd recon-intel
```

### 2. Set up environment variables

```bash
cp .env.example .env
```

Open `.env` and fill in your API keys (see [Environment Variables](#-environment-variables) below).

### 3. Set up the Python backend

```bash
# Create and activate a virtual environment
python -m venv venv

# Windows
venv\Scripts\activate

# macOS / Linux
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt
```

### 4. Build the MCP servers

Each MCP server is a standalone TypeScript Node.js process. You must build all four:

```bash
# News MCP
cd mcp-servers/news-mcp
npm install
npm run build
cd ../..

# Reddit MCP
cd mcp-servers/reddit-mcp
npm install
npm run build
cd ../..

# Tech Stack MCP
cd mcp-servers/techstack-mcp
npm install
npm run build
cd ../..

# Wayback MCP
cd mcp-servers/wayback-mcp
npm install
npm run build
cd ../..
```

### 5. Start the backend API

```bash
# From the root of the project (with venv activated)
uvicorn api:app --reload --port 8000
```

The API will be available at `http://localhost:8000`.  
Health check: `http://localhost:8000/health`

### 6. Start the frontend

```bash
cd frontend
npm install
npm run dev
```

The dashboard will be available at `http://localhost:3000`.

---

## 🔑 Environment Variables

Copy `.env.example` to `.env` and populate the values:

| Variable | Required | Description |
|----------|----------|-------------|
| `GROQ_API_KEY` | ✅ Yes | Your Groq API key for LLM inference. Get one free at [console.groq.com](https://console.groq.com) |

> **Note:** The MCP servers (news, Reddit, tech stack, wayback) use only free public APIs and require no additional API keys by default.

---

## 🖥️ Usage

### Via the Web Dashboard

1. Open `http://localhost:3000`
2. Enter **Your Company** name (e.g. `Stripe`)
3. Enter the **Competitor** name (e.g. `PayPal`)
4. Click **Run Research**
5. Watch as each agent completes in real time, then read the synthesized brief

### Via the CLI

```bash
# With venv activated, from the project root
python main.py
```

Edit the `run()` call in `main.py` with your company and competitor names.

### Via the API directly

```bash
curl -X POST http://localhost:8000/research/stream \
  -H "Content-Type: application/json" \
  -d '{"company": "Stripe", "competitor": "PayPal"}' \
  --no-buffer
```

---

## 🔌 MCP Servers

Each MCP server runs as a subprocess, communicating via JSON-RPC over stdio — the standard MCP transport.

| Server | Tools | Data Source |
|--------|-------|-------------|
| `news-mcp` | `search_competitor_news`, `search_topic_news` | Google News RSS |
| `reddit-mcp` | `search_reddit`, `search_hacker_news` | Reddit Search API, HN Algolia API |
| `techstack-mcp` | `detect_tech_stack` | HTTP headers + HTML meta tags |
| `wayback-mcp` | `get_snapshot_history`, `detect_page_changes` | Wayback Machine CDX API |

---

## 🤖 The Synthesizer Prompt

After all 4 agents complete, the Groq LLM synthesizes findings into a 4-section brief:

1. **Executive Summary** — 2 sentences: what's happening and what it means for you
2. **Key Signals** — Up to 5 highest-signal findings, one from each source category
3. **Risks to Watch** — 2-3 specific competitive threats
4. **Recommended Actions** — 3 concrete actions tied directly to signals found

---

## 🌐 Deployment

### Backend (FastAPI) — Render / Railway / Fly.io

**Environment variables to set on your platform:**
```
GROQ_API_KEY=your_key_here
```

**Start command:**
```bash
uvicorn api:app --host 0.0.0.0 --port $PORT
```

> ⚠️ The MCP servers must be built (`npm run build`) before deploying. Include the `mcp-servers/*/build/` output in your deploy package or add the build step to your CI/CD pipeline.

### Frontend (Next.js) — Vercel

1. Push to GitHub
2. Import the repo in [Vercel](https://vercel.com)
3. Set the **Root Directory** to `frontend`
4. Add environment variable:
   ```
   NEXT_PUBLIC_API_URL=https://your-backend-url.com
   ```
5. Deploy

> Make sure to update the CORS `allow_origins` in `api.py` to include your production frontend URL.

---

## 🧪 Development Tips

- The backend uses `asyncio.to_thread()` to run LangGraph (synchronous) without blocking the SSE stream
- MCP servers are spawned fresh per tool call — no persistent server process needed
- The `tools.py` file contains the stdio JSON-RPC bridge between Python and each Node.js MCP server
- LangGraph fan-out runs all 4 agents in parallel as a single "superstep"

---

## 📄 License

MIT — see [LICENSE](LICENSE) for details.
