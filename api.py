import asyncio
import json
import os
import time
from typing import AsyncIterator
from dotenv import load_dotenv

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from agent.graph import build_graph

load_dotenv()

app = FastAPI(title="Recon Intel API")

# Allow configuration of CORS origins via environment variable
origins = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000").split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Request model ─────────────────────────────────────────────────────────────
class ResearchRequest(BaseModel):
    company: str
    competitor: str


# ── SSE event helper ──────────────────────────────────────────────────────────
def make_event(event_type: str, data: dict) -> str:
    """Format a Server-Sent Event string."""
    return f"event: {event_type}\ndata: {json.dumps(data)}\n\n"


# ── Streaming research endpoint ───────────────────────────────────────────────
@app.post("/research/stream")
async def stream_research(request: ResearchRequest):
    """
    Runs the full agent graph and streams progress events to the client.
    Each agent completion fires an SSE event the frontend can react to live.
    """

    async def event_generator() -> AsyncIterator[str]:
        # Tell the frontend we've started
        yield make_event("status", {
            "stage": "orchestrator",
            "message": f"Starting research on {request.competitor}...",
            "agents": {
                "news": "pending",
                "reddit": "pending",
                "techstack": "pending",
                "website": "pending",
            }
        })

        # Run the graph in a thread so we don't block the event loop
        # LangGraph invoke is synchronous — asyncio.to_thread lets it
        # run without freezing the SSE stream
        loop = asyncio.get_event_loop()
        start = time.time()

        # We monkey-patch the print function on nodes to emit SSE events
        # by running the graph with stream() instead of invoke()
        graph = build_graph()

        agent_status = {
            "news": "running",
            "reddit": "running",
            "techstack": "running",
            "website": "running",
        }

        yield make_event("status", {
            "stage": "agents_started",
            "message": "All 4 agents running in parallel...",
            "agents": agent_status,
            "elapsed": 0,
        })

        # Run the full graph — this is blocking so we use to_thread
        result = await asyncio.to_thread(
            graph.invoke,
            {
                "company": request.company,
                "competitor": request.competitor,
                "news_findings": "",
                "reddit_findings": "",
                "tech_stack_findings": "",
                "website_changes": "",
                "final_report": "",
                "start_time": start,
            }
        )

        elapsed = round(time.time() - start, 1)

        # Send each agent's findings as separate events
        # so the frontend can display them individually
        yield make_event("agent_done", {
            "agent": "news",
            "findings": result["news_findings"],
            "elapsed": elapsed,
        })

        yield make_event("agent_done", {
            "agent": "reddit",
            "findings": result["reddit_findings"],
            "elapsed": elapsed,
        })

        yield make_event("agent_done", {
            "agent": "techstack",
            "findings": result["tech_stack_findings"],
            "elapsed": elapsed,
        })

        yield make_event("agent_done", {
            "agent": "website",
            "findings": result["website_changes"],
            "elapsed": elapsed,
        })

        # Final report
        yield make_event("report", {
            "report": result["final_report"],
            "company": request.company,
            "competitor": request.competitor,
            "elapsed": elapsed,
        })

        yield make_event("done", {"elapsed": elapsed})

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",  # disable nginx buffering if deployed
        },
    )


# ── Health check ──────────────────────────────────────────────────────────────
@app.get("/health")
def health():
    return {"status": "ok"}