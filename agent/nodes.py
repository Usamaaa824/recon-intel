import os
import time
from dotenv import load_dotenv
from langchain_groq import ChatGroq
from langchain_core.messages import HumanMessage

from agent.state import AgentState
from agent.prompts import SYNTHESIZER_PROMPT
from agent.tools import (
    search_competitor_news,
    search_topic_news,
    search_reddit,
    search_hacker_news,
    detect_tech_stack,
    get_snapshot_history,
    detect_page_changes,
)

load_dotenv()

llm = ChatGroq(
    model="llama-3.3-70b-versatile",
    temperature=0.3,
    api_key=os.getenv("GROQ_API_KEY"),
)


# ── Orchestrator ──────────────────────────────────────────────────────────────
def orchestrator(state: AgentState) -> dict:
    print(f"\n[Orchestrator] Starting research")
    print(f"  Company   : {state['company']}")
    print(f"  Competitor: {state['competitor']}")
    print(f"  Dispatching 4 agents in parallel...\n")
    return {"start_time": time.time()}


# ── News Agent ────────────────────────────────────────────────────────────────
def news_agent(state: AgentState) -> dict:
    t = time.time()
    print(f"[News Agent]       → started")

    company_news = search_competitor_news(state["competitor"], max_results=5)
    topic_news = search_topic_news(
        f"{state['competitor']} product launch OR funding OR strategy 2025",
        max_results=3,
    )

    findings = (
        f"=== COMPANY NEWS ===\n{company_news}\n\n"
        f"=== INDUSTRY CONTEXT ===\n{topic_news}"
    )

    print(f"[News Agent]       ✓ done ({time.time() - t:.1f}s)")
    return {"news_findings": findings}


# ── Reddit Agent ──────────────────────────────────────────────────────────────
def reddit_agent(state: AgentState) -> dict:
    t = time.time()
    print(f"[Reddit Agent]     → started")

    reddit_general = search_reddit(query=state["competitor"], max_results=5)
    reddit_complaints = search_reddit(
        query=f"{state['competitor']} problem OR issue OR switched OR bad",
        max_results=3,
        subreddit="entrepreneur",
    )
    hn_results = search_hacker_news(query=state["competitor"], max_results=4)

    findings = (
        f"=== REDDIT GENERAL ===\n{reddit_general}\n\n"
        f"=== REDDIT COMPLAINTS ===\n{reddit_complaints}\n\n"
        f"=== HACKER NEWS ===\n{hn_results}"
    )

    print(f"[Reddit Agent]     ✓ done ({time.time() - t:.1f}s)")
    return {"reddit_findings": findings}


# ── Tech Stack Agent ──────────────────────────────────────────────────────────
def tech_stack_agent(state: AgentState) -> dict:
    t = time.time()
    print(f"[Tech Stack Agent] → started")

    domain = f"{state['competitor'].lower().replace(' ', '')}.com"
    stack = detect_tech_stack(domain)

    print(f"[Tech Stack Agent] ✓ done ({time.time() - t:.1f}s)")
    return {"tech_stack_findings": stack}


# ── Website Agent ─────────────────────────────────────────────────────────────
def website_agent(state: AgentState) -> dict:
    t = time.time()
    print(f"[Website Agent]    → started")

    domain = f"{state['competitor'].lower().replace(' ', '')}.com"
    base_url = f"https://{domain}"

    homepage_changes = detect_page_changes(base_url)
    pricing_changes = detect_page_changes(f"{base_url}/pricing")
    history = get_snapshot_history(base_url, limit=5)

    findings = (
        f"=== HOMEPAGE CHANGES ===\n{homepage_changes}\n\n"
        f"=== PRICING PAGE CHANGES ===\n{pricing_changes}\n\n"
        f"=== SNAPSHOT HISTORY ===\n{history}"
    )

    print(f"[Website Agent]    ✓ done ({time.time() - t:.1f}s)")
    return {"website_changes": findings}


# ── Synthesizer ───────────────────────────────────────────────────────────────
def synthesizer(state: AgentState) -> dict:
    # All 4 agents have finished — calculate total parallel time
    elapsed = time.time() - state.get("start_time", time.time())
    print(f"\n[Synthesizer] All agents done in {elapsed:.1f}s total")
    print(f"[Synthesizer] Calling LLM to compile report...\n")

    prompt = SYNTHESIZER_PROMPT.format(
        company=state["company"],
        competitor=state["competitor"],
        news_findings=state["news_findings"],
        reddit_findings=state["reddit_findings"],
        tech_stack_findings=state["tech_stack_findings"],
        website_changes=state["website_changes"],
    )

    response = llm.invoke([HumanMessage(content=prompt)])
    return {"final_report": response.content}