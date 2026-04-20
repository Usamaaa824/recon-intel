import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const server = new McpServer({
  name: "techstack-mcp",
  version: "1.0.0",
});

// ── Types ─────────────────────────────────────────────────────────────────────
interface TechSignal {
  category: string;
  technology: string;
  evidence: string;
}

// ── Helper: inspect HTTP headers for tech signals ─────────────────────────────
// Servers publicly broadcast a lot about themselves in response headers
// This is 100% legal — it's reading what the server tells you
async function detectFromHeaders(domain: string): Promise<TechSignal[]> {
  const signals: TechSignal[] = [];

  try {
    const url = domain.startsWith("http") ? domain : `https://${domain}`;
    const response = await fetch(url, {
      method: "HEAD",
      headers: { "User-Agent": "Mozilla/5.0 (compatible; TechStackBot/1.0)" },
      // Don't follow too many redirects
      redirect: "follow",
    });

    const headers = response.headers;

    // Server technology
    const server = headers.get("server");
    if (server) {
      signals.push({
        category: "Web Server",
        technology: server,
        evidence: "Server response header",
      });
    }

    // CDN detection
    const via = headers.get("via");
    const cf = headers.get("cf-ray");
    const xCache = headers.get("x-cache");
    const xAmz = headers.get("x-amz-cf-id");
    const fastly = headers.get("x-served-by");
    const xVercel = headers.get("x-vercel-id");
    const xNetlify = headers.get("x-nf-request-id");

    if (cf) signals.push({ category: "CDN", technology: "Cloudflare", evidence: "cf-ray header present" });
    if (xAmz) signals.push({ category: "CDN", technology: "AWS CloudFront", evidence: "x-amz-cf-id header present" });
    if (fastly) signals.push({ category: "CDN", technology: "Fastly", evidence: "x-served-by header present" });
    if (xVercel) signals.push({ category: "Hosting", technology: "Vercel", evidence: "x-vercel-id header present" });
    if (xNetlify) signals.push({ category: "Hosting", technology: "Netlify", evidence: "x-nf-request-id header present" });
    if (via) signals.push({ category: "Proxy/CDN", technology: via, evidence: "via header" });

    // Framework hints
    const powered = headers.get("x-powered-by");
    if (powered) {
      signals.push({
        category: "Backend Framework",
        technology: powered,
        evidence: "x-powered-by header",
      });
    }

    // Cookie-based signals
    const cookies = headers.get("set-cookie") ?? "";
    if (cookies.includes("AWSALB") || cookies.includes("AWSELB")) {
      signals.push({ category: "Load Balancer", technology: "AWS ALB/ELB", evidence: "AWS load balancer cookie" });
    }
    if (cookies.includes("__cfduid") || cookies.includes("cf_clearance")) {
      signals.push({ category: "Security", technology: "Cloudflare Bot Management", evidence: "Cloudflare cookie" });
    }

    // Security headers as tech signals
    if (headers.get("x-shopify-shop-id")) {
      signals.push({ category: "E-commerce", technology: "Shopify", evidence: "x-shopify header" });
    }

  } catch (err) {
    // HEAD might be blocked — not an error, just no data
  }

  return signals;
}

// ── Helper: fetch homepage HTML and scan for tech fingerprints ────────────────
async function detectFromHTML(domain: string): Promise<TechSignal[]> {
  const signals: TechSignal[] = [];

  try {
    const url = domain.startsWith("http") ? domain : `https://${domain}`;
    const response = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      },
    });

    const html = await response.text();

    // Analytics platforms
    if (html.includes("google-analytics.com") || html.includes("gtag/js")) {
      signals.push({ category: "Analytics", technology: "Google Analytics", evidence: "GA script tag" });
    }
    if (html.includes("segment.com") || html.includes("analytics.js")) {
      signals.push({ category: "Analytics", technology: "Segment", evidence: "Segment script tag" });
    }
    if (html.includes("mixpanel.com")) {
      signals.push({ category: "Analytics", technology: "Mixpanel", evidence: "Mixpanel script tag" });
    }
    if (html.includes("amplitude.com")) {
      signals.push({ category: "Analytics", technology: "Amplitude", evidence: "Amplitude script tag" });
    }
    if (html.includes("heap.io") || html.includes("heapanalytics")) {
      signals.push({ category: "Analytics", technology: "Heap", evidence: "Heap script tag" });
    }

    // Marketing / CRM
    if (html.includes("hubspot.com") || html.includes("hs-scripts")) {
      signals.push({ category: "CRM/Marketing", technology: "HubSpot", evidence: "HubSpot script tag" });
    }
    if (html.includes("intercom.io") || html.includes("intercomcdn")) {
      signals.push({ category: "Support/Chat", technology: "Intercom", evidence: "Intercom script tag" });
    }
    if (html.includes("drift.com")) {
      signals.push({ category: "Support/Chat", technology: "Drift", evidence: "Drift script tag" });
    }
    if (html.includes("marketo.net")) {
      signals.push({ category: "Marketing Automation", technology: "Marketo", evidence: "Marketo script tag" });
    }
    if (html.includes("salesforce.com") || html.includes("pardot.com")) {
      signals.push({ category: "CRM", technology: "Salesforce/Pardot", evidence: "Salesforce script tag" });
    }

    // Frontend frameworks
    if (html.includes("__NEXT_DATA__") || html.includes("/_next/")) {
      signals.push({ category: "Frontend Framework", technology: "Next.js", evidence: "__NEXT_DATA__ or _next/ path" });
    }
    if (html.includes("__nuxt") || html.includes("/_nuxt/")) {
      signals.push({ category: "Frontend Framework", technology: "Nuxt.js", evidence: "__nuxt or _nuxt/ path" });
    }
    if (html.includes("gatsby") || html.includes("/static/gatsby")) {
      signals.push({ category: "Frontend Framework", technology: "Gatsby", evidence: "Gatsby static path" });
    }
    if (html.includes("data-reactroot") || html.includes("react-dom")) {
      signals.push({ category: "Frontend Framework", technology: "React", evidence: "React DOM markers" });
    }
    if (html.includes("ng-version") || html.includes("angular")) {
      signals.push({ category: "Frontend Framework", technology: "Angular", evidence: "ng-version attribute" });
    }

    // Infrastructure
    if (html.includes("amazonaws.com")) {
      signals.push({ category: "Cloud", technology: "AWS", evidence: "amazonaws.com reference" });
    }
    if (html.includes("googleapis.com") || html.includes("gstatic.com")) {
      signals.push({ category: "Cloud", technology: "Google Cloud/Firebase", evidence: "googleapis.com reference" });
    }
    if (html.includes("azurewebsites") || html.includes("azure.com")) {
      signals.push({ category: "Cloud", technology: "Microsoft Azure", evidence: "Azure reference" });
    }

    // Payment providers
    if (html.includes("stripe.com") || html.includes("js.stripe.com")) {
      signals.push({ category: "Payments", technology: "Stripe", evidence: "Stripe.js reference" });
    }
    if (html.includes("paypal.com") || html.includes("paypalobjects")) {
      signals.push({ category: "Payments", technology: "PayPal", evidence: "PayPal script reference" });
    }

    // CMS
    if (html.includes("wp-content") || html.includes("wp-includes")) {
      signals.push({ category: "CMS", technology: "WordPress", evidence: "wp-content path" });
    }
    if (html.includes("cdn.shopify.com") || html.includes("shopify")) {
      signals.push({ category: "E-commerce", technology: "Shopify", evidence: "Shopify CDN reference" });
    }
    if (html.includes("webflow.com")) {
      signals.push({ category: "Website Builder", technology: "Webflow", evidence: "Webflow reference" });
    }

    // A/B testing / feature flags
    if (html.includes("optimizely.com")) {
      signals.push({ category: "A/B Testing", technology: "Optimizely", evidence: "Optimizely script" });
    }
    if (html.includes("launchdarkly.com")) {
      signals.push({ category: "Feature Flags", technology: "LaunchDarkly", evidence: "LaunchDarkly script" });
    }

  } catch (err) {
    signals.push({
      category: "Error",
      technology: "Could not fetch homepage",
      evidence: err instanceof Error ? err.message : String(err),
    });
  }

  return signals;
}

// ── Format results ─────────────────────────────────────────────────────────────
function formatTechStack(
  domain: string,
  headerSignals: TechSignal[],
  htmlSignals: TechSignal[]
): string {
  const all = [...headerSignals, ...htmlSignals];

  if (all.length === 0) {
    return `No technology signals detected for ${domain}. The site may block automated requests.`;
  }

  // Group by category
  const byCategory: Record<string, TechSignal[]> = {};
  for (const s of all) {
    if (!byCategory[s.category]) byCategory[s.category] = [];
    byCategory[s.category].push(s);
  }

  const sections = Object.entries(byCategory).map(([cat, items]) => {
    const techs = items.map((i) => `${i.technology} (${i.evidence})`).join(", ");
    return `${cat}: ${techs}`;
  });

  return (
    `Technology stack detected for ${domain} (${all.length} signals):\n\n` +
    sections.join("\n")
  );
}

// ── Tool: detect_tech_stack ────────────────────────────────────────────────────
server.registerTool(
  "detect_tech_stack",
  {
    title: "Detect Tech Stack",
    description:
      "Detects the technology stack of a competitor's website by inspecting HTTP response headers and HTML source. Reveals their CDN, hosting, analytics tools, CRM, frontend framework, cloud provider, and payment processors. Changes in tech stack signal strategic shifts.",
    inputSchema: {
      domain: z
        .string()
        .describe(
          'The competitor website domain, e.g. "paypal.com" or "notion.so". Can include or omit https://'
        ),
    },
  },
  async ({ domain }) => {
    try {
      const [headerSignals, htmlSignals] = await Promise.all([
        detectFromHeaders(domain),
        detectFromHTML(domain),
      ]);
      const text = formatTechStack(domain, headerSignals, htmlSignals);
      return { content: [{ type: "text", text }] };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      return {
        content: [{ type: "text", text: `Error detecting tech stack: ${msg}` }],
        isError: true,
      };
    }
  }
);

// ── Start server ──────────────────────────────────────────────────────────────
const transport = new StdioServerTransport();
await server.connect(transport);