from langgraph.graph import StateGraph, START, END

from agent.state import AgentState
from agent.nodes import (
    orchestrator,
    news_agent,
    reddit_agent,
    tech_stack_agent,
    website_agent,
    synthesizer,
)


def build_graph():
    graph = StateGraph(AgentState)

    # Register all nodes — same as before
    graph.add_node("orchestrator", orchestrator)
    graph.add_node("news_agent", news_agent)
    graph.add_node("reddit_agent", reddit_agent)
    graph.add_node("tech_stack_agent", tech_stack_agent)
    graph.add_node("website_agent", website_agent)
    graph.add_node("synthesizer", synthesizer)

    # Entry point
    graph.add_edge(START, "orchestrator")

    # ── FAN-OUT ──────────────────────────────────────────────────────────────
    # One edge from orchestrator to EACH agent
    # LangGraph detects multiple outgoing edges from the same node
    # and runs all 4 as a single "superstep" — simultaneously
    graph.add_edge("orchestrator", "news_agent")
    graph.add_edge("orchestrator", "reddit_agent")
    graph.add_edge("orchestrator", "tech_stack_agent")
    graph.add_edge("orchestrator", "website_agent")

    # ── FAN-IN ───────────────────────────────────────────────────────────────
    # Pass a LIST as the source — LangGraph waits for every node
    # in that list to finish writing to state before synthesizer runs
    graph.add_edge(
        ["news_agent", "reddit_agent", "tech_stack_agent", "website_agent"],
        "synthesizer"
    )

    graph.add_edge("synthesizer", END)

    return graph.compile()