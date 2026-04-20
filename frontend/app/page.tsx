"use client";

import { useState } from "react";
import AgentCard from "@/components/AgentCard";
import ReportCard from "@/components/ReportCard";
import { AgentStatuses, AgentFindings, ReportData } from "@/types";

const AGENTS = [
  { key: "news" as const,     label: "News Agent",       icon: "◈", description: "news.google.com/rss · press, launches, funding" },
  { key: "reddit" as const,   label: "Community Agent",  icon: "◉", description: "reddit.com/search · hn.algolia.com · sentiment" },
  { key: "techstack" as const,label: "Tech Stack Agent", icon: "◎", description: "HTTP headers · HTML fingerprinting · infra" },
  { key: "website" as const,  label: "Website Agent",    icon: "◐", description: "web.archive.org/cdx · pricing & content delta" },
];

export default function Home() {
  const [company, setCompany] = useState("");
  const [competitor, setCompetitor] = useState("");
  const [loading, setLoading] = useState(false);
  const [started, setStarted] = useState(false);
  const [stage, setStage] = useState("");

  const [agentStatuses, setAgentStatuses] = useState<AgentStatuses>({
    news: "pending", reddit: "pending", techstack: "pending", website: "pending",
  });
  const [findings, setFindings] = useState<AgentFindings>({
    news: "", reddit: "", techstack: "", website: "" ,
  });
  const [report, setReport] = useState<ReportData | null>(null);

  const reset = () => {
    setAgentStatuses({ news: "pending", reddit: "pending", techstack: "pending", website: "pending" });
    setFindings({ news: "", reddit: "", techstack: "", website: "" });
    setReport(null);
    setStage("");
    setStarted(false);
  };

  const runResearch = async () => {
    if (!company.trim() || !competitor.trim() || loading) return;
    reset();
    await new Promise(r => setTimeout(r, 50)); // let reset render
    setLoading(true);
    setStarted(true);

    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
      const response = await fetch(`${apiUrl}/research/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ company, competitor }),
      });

      if (!response.body) throw new Error("No response body");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop() ?? "";

        for (const part of parts) {
          if (!part.trim()) continue;
          const eventMatch = part.match(/^event: (.+)$/m);
          const dataMatch = part.match(/^data: (.+)$/m);
          if (!eventMatch || !dataMatch) continue;

          const eventType = eventMatch[1];
          const data = JSON.parse(dataMatch[1]);

          if (eventType === "status") {
            setStage(data.message);
            if (data.agents) {
              setAgentStatuses(prev => ({ ...prev, ...data.agents }));
            }
          }

          if (eventType === "agent_done") {
            const key = data.agent as keyof AgentFindings;
            setFindings(prev => ({ ...prev, [key]: data.findings }));
            setAgentStatuses(prev => ({ ...prev, [key]: "done" }));
          }

          if (eventType === "report") {
            setReport(data as ReportData);
            setStage("Mission complete");
          }

          if (eventType === "done") {
            setLoading(false);
          }
        }
      }
    } catch (err) {
      setStage("Connection error — is FastAPI running on port 8000?");
      setLoading(false);
    }
  };

  const allDone = Object.values(agentStatuses).every(s => s === "done");

  return (
    <main style={{ minHeight: "100vh", padding: "0 16px 80px" }}>
      <div style={{ maxWidth: "680px", margin: "0 auto", paddingTop: "64px" }}>

        {/* ── LOGO ── */}
        <div style={{ marginBottom: "56px" }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: "12px", marginBottom: "8px" }}>
            <h1
              className="font-display cursor-blink"
              style={{
                fontSize: "42px",
                fontWeight: 800,
                letterSpacing: "-0.03em",
                color: "var(--text)",
                lineHeight: 1,
              }}
            >
              RECON
            </h1>
            <span
              className="font-mono"
              style={{
                fontSize: "11px",
                color: "var(--accent)",
                letterSpacing: "0.15em",
                fontWeight: 500,
                border: "1px solid var(--accent-dim)",
                padding: "3px 8px",
                borderRadius: "4px",
                background: "var(--accent-dim)",
              }}
            >
              BETA
            </span>
          </div>
          <p
            className="font-mono"
            style={{ fontSize: "12px", color: "var(--text-muted)", letterSpacing: "0.05em" }}
          >
            AI competitive intelligence · LangGraph · 4 MCP servers · Groq Llama 3.3 70B
          </p>
        </div>

        {/* ── INPUT PANEL ── */}
        <div
          style={{
            background: "var(--surface)",
            border: "1px solid var(--border)",
            borderRadius: "12px",
            padding: "24px",
            marginBottom: "24px",
          }}
        >
          <div
            className="font-mono"
            style={{
              fontSize: "10px",
              color: "var(--accent)",
              letterSpacing: "0.15em",
              marginBottom: "16px",
            }}
          >
            MISSION PARAMETERS
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "16px" }}>
            <div>
              <label
                className="font-mono"
                style={{ display: "block", fontSize: "10px", color: "var(--text-muted)", letterSpacing: "0.1em", marginBottom: "8px" }}
              >
                YOUR COMPANY
              </label>
              <input
                type="text"
                value={company}
                placeholder="e.g. Acme Corp"
                onChange={e => setCompany(e.target.value)}
                onKeyDown={e => e.key === "Enter" && runResearch()}
                disabled={loading}
                style={{
                  width: "100%",
                  background: "var(--bg)",
                  border: "1px solid var(--border)",
                  borderRadius: "8px",
                  padding: "10px 14px",
                  fontSize: "14px",
                  color: "var(--text)",
                  fontFamily: "'IBM Plex Sans', sans-serif",
                  outline: "none",
                  transition: "border-color 0.2s",
                }}
                onFocus={e => (e.target.style.borderColor = "var(--accent)")}
                onBlur={e => (e.target.style.borderColor = "var(--border)")}
              />
            </div>
            <div>
              <label
                className="font-mono"
                style={{ display: "block", fontSize: "10px", color: "var(--text-muted)", letterSpacing: "0.1em", marginBottom: "8px" }}
              >
                TARGET COMPETITOR
              </label>
              <input
                type="text"
                value={competitor}
                placeholder="e.g. Globex"
                onChange={e => setCompetitor(e.target.value)}
                onKeyDown={e => e.key === "Enter" && runResearch()}
                disabled={loading}
                style={{
                  width: "100%",
                  background: "var(--bg)",
                  border: "1px solid var(--border)",
                  borderRadius: "8px",
                  padding: "10px 14px",
                  fontSize: "14px",
                  color: "var(--text)",
                  fontFamily: "'IBM Plex Sans', sans-serif",
                  outline: "none",
                  transition: "border-color 0.2s",
                }}
                onFocus={e => (e.target.style.borderColor = "var(--accent)")}
                onBlur={e => (e.target.style.borderColor = "var(--border)")}
              />
            </div>
          </div>

          <button
            onClick={runResearch}
            disabled={loading || !company.trim() || !competitor.trim()}
            style={{
              width: "100%",
              background: loading ? "transparent" : "var(--accent)",
              border: `1px solid ${loading ? "var(--accent)" : "var(--accent)"}`,
              borderRadius: "8px",
              padding: "12px",
              fontSize: "13px",
              fontWeight: 600,
              fontFamily: "'Syne', sans-serif",
              letterSpacing: "0.08em",
              color: loading ? "var(--accent)" : "#000",
              cursor: loading ? "not-allowed" : "pointer",
              transition: "all 0.2s ease",
              opacity: (!company.trim() || !competitor.trim()) ? 0.4 : 1,
            }}
          >
            {loading ? "RUNNING INTELLIGENCE SWEEP..." : "INITIATE RECON"}
          </button>
        </div>

        {/* ── STATUS LINE ── */}
        {stage && (
          <div
            className="font-mono animate-fade-in"
            style={{
              fontSize: "11px",
              color: "var(--text-muted)",
              textAlign: "center",
              marginBottom: "20px",
              letterSpacing: "0.05em",
            }}
          >
            <span style={{ color: "var(--accent)", marginRight: "8px" }}>▶</span>
            {stage.toUpperCase()}
          </div>
        )}

        {/* ── AGENT GRID ── */}
        {started && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", marginBottom: "24px" }}>
            {AGENTS.map((agent, i) => (
              <AgentCard
                key={agent.key}
                label={agent.label}
                description={agent.description}
                icon={agent.icon}
                status={agentStatuses[agent.key]}
                findings={findings[agent.key]}
                index={i}
              />
            ))}
          </div>
        )}

        {/* ── FINAL REPORT ── */}
        {report && (
          <ReportCard
            report={report.report}
            company={report.company}
            competitor={report.competitor}
            elapsed={report.elapsed}
          />
        )}

      </div>
    </main>
  );
}