import asyncio
import json
import subprocess
from pathlib import Path

# ── Path to the compiled MCP server ──────────────────────────────────────────
# Adjust this to match your actual project path
NEWS_MCP_PATH = str(
    Path(__file__).parent.parent / "mcp-servers" / "news-mcp" / "build" / "index.js"
)

REDDIT_MCP_PATH = str(
    Path(__file__).parent.parent / "mcp-servers" / "reddit-mcp" / "build" / "index.js"
)
TECHSTACK_MCP_PATH = str(
    Path(__file__).parent.parent / "mcp-servers" / "techstack-mcp" / "build" / "index.js"
)

WAYBACK_MCP_PATH = str(
    Path(__file__).parent.parent / "mcp-servers" / "wayback-mcp" / "build" / "index.js"
)

async def call_mcp_tool(server_path: str, tool_name: str, arguments: dict) -> str:
    """
    Spawns the MCP server as a subprocess, sends a tool call via JSON-RPC over
    stdio, and returns the text result.

    This is the raw transport layer — in later days we'll wrap this more cleanly.
    """
    # The JSON-RPC request MCP uses
    request = {
        "jsonrpc": "2.0",
        "id": 1,
        "method": "tools/call",
        "params": {
            "name": tool_name,
            "arguments": arguments,
        },
    }

    # Spawn the node process
    process = await asyncio.create_subprocess_exec(
        "node",
        server_path,
        stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )

    # MCP requires an initialization handshake before any tool call
    init_request = {
        "jsonrpc": "2.0",
        "id": 0,
        "method": "initialize",
        "params": {
            "protocolVersion": "2024-11-05",
            "capabilities": {},
            "clientInfo": {"name": "competitor-intel-agent", "version": "1.0.0"},
        },
    }

    # Send init then tool call, each newline-delimited
    payload = (
        json.dumps(init_request) + "\n" + json.dumps(request) + "\n"
    ).encode()

    stdout, stderr = await process.communicate(input=payload)

    if process.returncode != 0 and stderr:
        return f"MCP server error: {stderr.decode()}"

    # Parse responses — stdout has one JSON object per line
    results = []
    for line in stdout.decode().strip().split("\n"):
        line = line.strip()
        if not line:
            continue
        try:
            obj = json.loads(line)
            # We only care about the tool call response (id=1)
            if obj.get("id") == 1 and "result" in obj:
                content = obj["result"].get("content", [])
                for block in content:
                    if block.get("type") == "text":
                        results.append(block["text"])
        except json.JSONDecodeError:
            continue

    return "\n".join(results) if results else "No results returned from MCP server."


def search_competitor_news(company_name: str, max_results: int = 5) -> str:
    """Synchronous wrapper — LangGraph nodes are sync by default."""
    return asyncio.run(
        call_mcp_tool(
            NEWS_MCP_PATH,
            "search_competitor_news",
            {"company_name": company_name, "max_results": max_results},
        )
    )

def search_topic_news(topic: str, max_results: int = 5) -> str:
    """Search broader industry topics."""
    return asyncio.run(
        call_mcp_tool(
            NEWS_MCP_PATH,
            "search_topic_news",
            {"topic": topic, "max_results": max_results},
        )
    )

def search_reddit(query: str, max_results: int = 5, subreddit: str = None) -> str:
    """Search Reddit for competitor mentions and community sentiment."""
    args: dict = {"query": query, "max_results": max_results}
    if subreddit:
        args["subreddit"] = subreddit
    return asyncio.run(
        call_mcp_tool(REDDIT_MCP_PATH, "search_reddit", args)
    )


def search_hacker_news(query: str, max_results: int = 5) -> str:
    """Search Hacker News for competitor mentions among tech insiders."""
    return asyncio.run(
        call_mcp_tool(
            REDDIT_MCP_PATH,
            "search_hacker_news",
            {"query": query, "max_results": max_results},
        )
    )

def detect_tech_stack(domain: str) -> str:
    return asyncio.run(
        call_mcp_tool(TECHSTACK_MCP_PATH, "detect_tech_stack", {"domain": domain})
    )


def get_snapshot_history(url: str, limit: int = 10) -> str:
    return asyncio.run(
        call_mcp_tool(WAYBACK_MCP_PATH, "get_snapshot_history", {"url": url, "limit": limit})
    )


def detect_page_changes(url: str) -> str:
    return asyncio.run(
        call_mcp_tool(WAYBACK_MCP_PATH, "detect_page_changes", {"url": url})
    )