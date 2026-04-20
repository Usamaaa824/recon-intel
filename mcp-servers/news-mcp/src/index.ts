import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { XMLParser } from "fast-xml-parser";

// ── Create the MCP server ─────────────────────────────────────────────────────
const server = new McpServer({
  name: "news-mcp",
  version: "1.0.0",
});

// ── XML parser instance (reused across calls) ─────────────────────────────────
const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
});

// ── Types ─────────────────────────────────────────────────────────────────────
interface NewsItem {
  title: string;
  source: string;
  published: string;
  link: string;
}

// ── Helper: fetch & parse Google News RSS ─────────────────────────────────────
async function fetchGoogleNews(
  query: string,
  maxResults: number
): Promise<NewsItem[]> {
  const encoded = encodeURIComponent(query);
  const url = `https://news.google.com/rss/search?q=${encoded}&hl=en-US&gl=US&ceid=US:en`;

  const response = await fetch(url, {
    headers: {
      // Google News RSS works without auth but needs a browser-like UA
      "User-Agent":
        "Mozilla/5.0 (compatible; ReconIntelBot/1.0; +https://github.com/usama/recon-intel)",
    },
  });

  if (!response.ok) {
    throw new Error(`Google News RSS returned ${response.status}`);
  }

  const xml = await response.text();
  const parsed = xmlParser.parse(xml);

  // Navigate the RSS structure: rss → channel → item[]
  const items = parsed?.rss?.channel?.item;
  if (!items) return [];

  // RSS can return a single item (object) or multiple (array) — normalize both
  const itemArray = Array.isArray(items) ? items : [items];

  return itemArray.slice(0, maxResults).map((item: any) => ({
    title: item.title ?? "No title",
    // Source is nested: <source url="...">Publisher Name</source>
    source: item.source?.["#text"] ?? item.source ?? "Unknown source",
    published: item.pubDate ?? "Unknown date",
    link: item.link ?? "",
  }));
}

// ── Helper: format results into clean text for the LLM ───────────────────────
function formatNewsResults(items: NewsItem[], query: string): string {
  if (items.length === 0) {
    return `No recent news found for "${query}".`;
  }

  const lines = items.map(
    (item, i) =>
      `${i + 1}. ${item.title}\n   Source: ${item.source}\n   Published: ${item.published}\n   URL: ${item.link}`
  );

  return `Found ${items.length} recent news articles for "${query}":\n\n${lines.join("\n\n")}`;
}

// ── Tool 1: search_competitor_news ───────────────────────────────────────────
server.registerTool(
  "search_competitor_news",
  {
    title: "Search Competitor News",
    description:
      "Searches Google News RSS for recent articles about a competitor company. Returns titles, sources, and publish dates. Use this to find press coverage, product launches, funding news, and executive changes.",
    inputSchema: {
      company_name: z
        .string()
        .describe(
          'The competitor company name to search for, e.g. "PayPal" or "Stripe"'
        ),
      max_results: z
        .number()
        .min(1)
        .max(10)
        .default(5)
        .describe("Number of articles to return (1-10, default 5)"),
    },
  },
  async ({ company_name, max_results }) => {
    try {
      const items = await fetchGoogleNews(company_name, max_results ?? 5);
      const text = formatNewsResults(items, company_name);
      return { content: [{ type: "text", text }] };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      return {
        content: [{ type: "text", text: `Error fetching news: ${msg}` }],
        isError: true,
      };
    }
  }
);

// ── Tool 2: search_topic_news ─────────────────────────────────────────────────
server.registerTool(
  "search_topic_news",
  {
    title: "Search Topic News",
    description:
      "Searches Google News RSS for a broader topic or keyword — useful for industry trends, regulatory news, or technology shifts that affect a competitor's market. E.g. 'buy now pay later regulation' or 'fintech layoffs 2025'.",
    inputSchema: {
      topic: z
        .string()
        .describe("The topic or keyword phrase to search for in Google News"),
      max_results: z
        .number()
        .min(1)
        .max(10)
        .default(5)
        .describe("Number of articles to return (1-10, default 5)"),
    },
  },
  async ({ topic, max_results }) => {
    try {
      const items = await fetchGoogleNews(topic, max_results ?? 5);
      const text = formatNewsResults(items, topic);
      return { content: [{ type: "text", text }] };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      return {
        content: [{ type: "text", text: `Error fetching news: ${msg}` }],
        isError: true,
      };
    }
  }
);

// ── Start the server on stdio (how Claude Desktop and LangGraph connect) ──────
const transport = new StdioServerTransport();
await server.connect(transport);