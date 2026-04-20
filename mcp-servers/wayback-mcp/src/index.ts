import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const server = new McpServer({
  name: "wayback-mcp",
  version: "1.0.0",
});

// ── Types ─────────────────────────────────────────────────────────────────────
interface Snapshot {
  timestamp: string;
  url: string;
  statusCode: string;
  formattedDate: string;
}

// ── Helper: get snapshot history from Wayback CDX API ────────────────────────
// CDX API docs: https://github.com/internetarchive/wayback/tree/master/wayback-cdx-server
async function getSnapshots(url: string, limit: number): Promise<Snapshot[]> {
  const params = new URLSearchParams({
    url,
    output: "json",
    limit: String(limit),
    fl: "timestamp,original,statuscode",
    filter: "statuscode:200",  // only successful captures
    from: getDateMonthsAgo(6), // last 6 months
  });

  const cdxUrl = `http://web.archive.org/cdx/search/cdx?${params.toString()}`;

  const response = await fetch(cdxUrl, {
    headers: { "User-Agent": "CompetitorIntelBot/1.0" },
  });

  if (!response.ok) {
    throw new Error(`Wayback CDX API returned ${response.status}`);
  }

  const data = await response.json() as string[][];

  // First row is headers ["timestamp","original","statuscode"] — skip it
  const rows = data.slice(1);

  return rows.map(([timestamp, original, statusCode]) => ({
    timestamp,
    url: `https://web.archive.org/web/${timestamp}/${original}`,
    statusCode,
    formattedDate: formatTimestamp(timestamp),
  }));
}

// ── Helper: fetch text content of a Wayback snapshot ─────────────────────────
async function fetchSnapshotText(waybackUrl: string): Promise<string> {
  const response = await fetch(waybackUrl, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
    },
  });

  if (!response.ok) return "";

  const html = await response.text();

  // Strip HTML tags to get plain text — rough but effective
  const text = html
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Return first 2000 chars — enough to detect pricing/copy changes
  return text.slice(0, 2000);
}

// ── Utility: format Wayback timestamp (20240115123045 → Jan 15 2024) ─────────
function formatTimestamp(ts: string): string {
  const year = ts.slice(0, 4);
  const month = ts.slice(4, 6);
  const day = ts.slice(6, 8);
  const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  return `${months[parseInt(month) - 1]} ${parseInt(day)} ${year}`;
}

// ── Utility: date string 6 months ago in YYYYMMDD format ─────────────────────
function getDateMonthsAgo(months: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() - months);
  return d.toISOString().slice(0, 10).replace(/-/g, "");
}

// ── Utility: find changed words between two texts ─────────────────────────────
function findKeyChanges(oldText: string, newText: string): string[] {
  const changes: string[] = [];

  // Check for pricing signals
  const pricePattern = /\$[\d,]+(?:\.\d{2})?(?:\/(?:mo|month|yr|year|user))?/gi;
  const oldPrices = oldText.match(pricePattern) ?? [];
  const newPrices = newText.match(pricePattern) ?? [];

  if (JSON.stringify(oldPrices) !== JSON.stringify(newPrices)) {
    changes.push(
      `Pricing changed: was [${oldPrices.join(", ") || "none found"}], now [${newPrices.join(", ") || "none found"}]`
    );
  }

  // Check for feature keyword signals
  const featureKeywords = [
    "free", "enterprise", "unlimited", "new", "beta",
    "launch", "coming soon", "available now", "deprecated",
  ];
  for (const kw of featureKeywords) {
    const wasPresent = oldText.toLowerCase().includes(kw);
    const isPresent = newText.toLowerCase().includes(kw);
    if (wasPresent && !isPresent) {
      changes.push(`Keyword removed: "${kw}"`);
    } else if (!wasPresent && isPresent) {
      changes.push(`Keyword added: "${kw}"`);
    }
  }

  // Significant length change (>20% difference = major rewrite)
  const lengthDiff = Math.abs(newText.length - oldText.length);
  const pctChange = (lengthDiff / Math.max(oldText.length, 1)) * 100;
  if (pctChange > 20) {
    changes.push(
      `Major content change: page content changed by ~${Math.round(pctChange)}%`
    );
  }

  return changes;
}

// ── Tool 1: get_snapshot_history ──────────────────────────────────────────────
server.registerTool(
  "get_snapshot_history",
  {
    title: "Get Website Snapshot History",
    description:
      "Returns a history of when the Wayback Machine archived a specific page. Use this to see how frequently a competitor updates a key page (pricing, features, homepage) and when the most recent changes happened.",
    inputSchema: {
      url: z
        .string()
        .describe(
          'Full URL of the page to check, e.g. "https://notion.so/pricing" or "https://paypal.com"'
        ),
      limit: z
        .number()
        .min(2)
        .max(20)
        .default(10)
        .describe("Number of recent snapshots to retrieve (default 10)"),
    },
  },
  async ({ url, limit }) => {
    try {
      const snapshots = await getSnapshots(url, limit ?? 10);

      if (snapshots.length === 0) {
        return {
          content: [{
            type: "text",
            text: `No Wayback Machine snapshots found for ${url} in the last 6 months.`,
          }],
        };
      }

      const lines = snapshots.map(
        (s, i) => `${i + 1}. ${s.formattedDate} → ${s.url}`
      );

      const text =
        `Found ${snapshots.length} snapshots for ${url}:\n\n` +
        lines.join("\n");

      return { content: [{ type: "text", text }] };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      return {
        content: [{ type: "text", text: `Error fetching snapshots: ${msg}` }],
        isError: true,
      };
    }
  }
);

// ── Tool 2: detect_page_changes ───────────────────────────────────────────────
server.registerTool(
  "detect_page_changes",
  {
    title: "Detect Page Changes",
    description:
      "Compares the two most recent Wayback Machine snapshots of a page to detect what changed. Particularly useful for competitor pricing pages, feature pages, and homepages. Detects pricing changes, added/removed keywords, and major content rewrites.",
    inputSchema: {
      url: z
        .string()
        .describe(
          'Full URL to compare, e.g. "https://notion.so/pricing". Best results with pricing or features pages.'
        ),
    },
  },
  async ({ url }) => {
    try {
      // Get 2 most recent snapshots
      const snapshots = await getSnapshots(url, 2);

      if (snapshots.length < 2) {
        return {
          content: [{
            type: "text",
            text: `Not enough snapshots to compare for ${url}. Need at least 2 archived versions.`,
          }],
        };
      }

      const [latest, previous] = snapshots;

      // Fetch both snapshot texts in parallel
      const [latestText, previousText] = await Promise.all([
        fetchSnapshotText(latest.url),
        fetchSnapshotText(previous.url),
      ]);

      const changes = findKeyChanges(previousText, latestText);

      let text = `Comparing snapshots of ${url}:\n`;
      text += `  Previous: ${previous.formattedDate}\n`;
      text += `  Latest:   ${latest.formattedDate}\n\n`;

      if (changes.length === 0) {
        text += "No significant changes detected between these two snapshots.";
      } else {
        text += `Detected ${changes.length} change(s):\n`;
        text += changes.map((c, i) => `${i + 1}. ${c}`).join("\n");
      }

      return { content: [{ type: "text", text }] };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      return {
        content: [{ type: "text", text: `Error detecting changes: ${msg}` }],
        isError: true,
      };
    }
  }
);

// ── Start server ──────────────────────────────────────────────────────────────
const transport = new StdioServerTransport();
await server.connect(transport);