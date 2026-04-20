import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const server = new McpServer({
  name: "reddit-mcp",
  version: "1.0.0",
});

// ── Types ─────────────────────────────────────────────────────────────────────
interface RedditPost {
  title: string;
  subreddit: string;
  score: number;
  numComments: number;
  url: string;
  selfText: string;
  created: string;
}

interface HNPost {
  title: string;
  score: number;
  numComments: number;
  url: string;
  created: string;
  author: string;
}

// ── Helper: fetch Reddit search results ──────────────────────────────────────
// Reddit exposes a free JSON API by appending .json to any URL
// No auth needed for public read-only search
async function searchReddit(
  query: string,
  maxResults: number,
  subreddit?: string
): Promise<RedditPost[]> {
  const base = subreddit
    ? `https://www.reddit.com/r/${subreddit}/search.json`
    : "https://www.reddit.com/search.json";

  const params = new URLSearchParams({
    q: query,
    sort: "relevance",
    t: "month",       // posts from last month
    limit: String(maxResults),
    restrict_sr: subreddit ? "true" : "false",
  });

  const url = `${base}?${params.toString()}`;

  const response = await fetch(url, {
    headers: {
      // Reddit requires a descriptive User-Agent, otherwise returns 429
      "User-Agent": "CompetitorIntelBot/1.0 (by /u/competitor_intel_agent)",
    },
  });

  if (!response.ok) {
    throw new Error(`Reddit API returned ${response.status}`);
  }

  const data = await response.json() as any;
  const posts = data?.data?.children ?? [];

  return posts.map((child: any) => {
    const p = child.data;
    return {
      title: p.title ?? "No title",
      subreddit: p.subreddit_name_prefixed ?? "r/unknown",
      score: p.score ?? 0,
      numComments: p.num_comments ?? 0,
      url: `https://reddit.com${p.permalink}`,
      // selfText can be long — trim to 300 chars for the LLM
      selfText: (p.selftext ?? "").slice(0, 300),
      created: new Date(p.created_utc * 1000).toISOString().split("T")[0],
    };
  });
}

// ── Helper: fetch Hacker News via Algolia search API ─────────────────────────
// Algolia powers HN search, completely free and fast
async function searchHackerNews(
  query: string,
  maxResults: number
): Promise<HNPost[]> {
  const params = new URLSearchParams({
    query,
    tags: "story",          // only top-level stories, not comments
    hitsPerPage: String(maxResults),
    numericFilters: `created_at_i>${Math.floor(Date.now() / 1000) - 60 * 24 * 3600}`, // last 60 days
  });

  const url = `https://hn.algolia.com/api/v1/search?${params.toString()}`;

  const response = await fetch(url, {
    headers: { "User-Agent": "CompetitorIntelBot/1.0" },
  });

  if (!response.ok) {
    throw new Error(`HN Algolia API returned ${response.status}`);
  }

  const data = await response.json() as any;
  const hits = data?.hits ?? [];

  return hits.map((hit: any) => ({
    title: hit.title ?? "No title",
    score: hit.points ?? 0,
    numComments: hit.num_comments ?? 0,
    url: hit.url ?? `https://news.ycombinator.com/item?id=${hit.objectID}`,
    created: new Date(hit.created_at).toISOString().split("T")[0],
    author: hit.author ?? "unknown",
  }));
}

// ── Formatters ────────────────────────────────────────────────────────────────
function formatRedditResults(posts: RedditPost[], query: string): string {
  if (posts.length === 0) return `No Reddit posts found for "${query}".`;

  const lines = posts.map(
    (p, i) =>
      `${i + 1}. [${p.subreddit}] ${p.title}\n` +
      `   Score: ${p.score} | Comments: ${p.numComments} | Date: ${p.created}\n` +
      `   URL: ${p.url}` +
      (p.selfText ? `\n   Preview: ${p.selfText}...` : "")
  );

  return (
    `Found ${posts.length} Reddit posts for "${query}":\n\n` +
    lines.join("\n\n")
  );
}

function formatHNResults(posts: HNPost[], query: string): string {
  if (posts.length === 0) return `No Hacker News posts found for "${query}".`;

  const lines = posts.map(
    (p, i) =>
      `${i + 1}. ${p.title}\n` +
      `   Points: ${p.score} | Comments: ${p.numComments} | Date: ${p.created}\n` +
      `   Author: ${p.author}\n` +
      `   URL: ${p.url}`
  );

  return (
    `Found ${posts.length} Hacker News posts for "${query}":\n\n` +
    lines.join("\n\n")
  );
}

// ── Tool 1: search_reddit ─────────────────────────────────────────────────────
server.registerTool(
  "search_reddit",
  {
    title: "Search Reddit",
    description:
      "Searches Reddit for posts mentioning a company or topic. Returns post titles, scores, comment counts, and previews. High scores and comment counts indicate strong community sentiment — positive or negative. Useful for finding user complaints, feature requests, and competitor comparisons.",
    inputSchema: {
      query: z
        .string()
        .describe('Search query, e.g. "PayPal fees too high" or "Stripe vs PayPal"'),
      max_results: z
        .number()
        .min(1)
        .max(10)
        .default(5)
        .describe("Number of posts to return (1-10, default 5)"),
      subreddit: z
        .string()
        .optional()
        .describe(
          'Optional: restrict to a specific subreddit, e.g. "entrepreneur" or "startups". Leave empty to search all of Reddit.'
        ),
    },
  },
  async ({ query, max_results, subreddit }) => {
    try {
      const posts = await searchReddit(query, max_results ?? 5, subreddit);
      const text = formatRedditResults(posts, query);
      return { content: [{ type: "text", text }] };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      return {
        content: [{ type: "text", text: `Error fetching Reddit data: ${msg}` }],
        isError: true,
      };
    }
  }
);

// ── Tool 2: search_hacker_news ────────────────────────────────────────────────
server.registerTool(
  "search_hacker_news",
  {
    title: "Search Hacker News",
    description:
      "Searches Hacker News for stories and discussions about a company or technology. HN is read by founders, engineers, and investors — high traction here signals strong industry mindshare. Useful for spotting technical criticism, acquisition rumors, and product launches discussed by insiders.",
    inputSchema: {
      query: z
        .string()
        .describe('Search query, e.g. "PayPal" or "fintech payments 2025"'),
      max_results: z
        .number()
        .min(1)
        .max(10)
        .default(5)
        .describe("Number of stories to return (1-10, default 5)"),
    },
  },
  async ({ query, max_results }) => {
    try {
      const posts = await searchHackerNews(query, max_results ?? 5);
      const text = formatHNResults(posts, query);
      return { content: [{ type: "text", text }] };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      return {
        content: [{ type: "text", text: `Error fetching HN data: ${msg}` }],
        isError: true,
      };
    }
  }
);

// ── Start server ──────────────────────────────────────────────────────────────
const transport = new StdioServerTransport();
await server.connect(transport);