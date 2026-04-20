import { useState } from "react";

interface Props {
  report: string;
  company: string;
  competitor: string;
  elapsed: number;
}

function parseReport(raw: string) {
  const sections: { heading: string; content: string }[] = [];
  const lines = raw.split("\n");
  let current: { heading: string; content: string } | null = null;

  for (const line of lines) {
    if (line.startsWith("## ")) {
      if (current) sections.push(current);
      current = { heading: line.replace("## ", "").trim(), content: "" };
    } else if (current) {
      current.content += line + "\n";
    }
  }
  if (current) sections.push(current);
  return sections;
}

function renderContent(content: string) {
  return content.trim().split("\n").map((line, i) => {
    const t = line.trim();
    if (!t) return null;
    const text = t.startsWith("* ") || t.startsWith("- ") ? t.slice(2) : t;
    const isBullet = t.startsWith("* ") || t.startsWith("- ");

    return (
      <div
        key={i}
        style={{
          display: "flex",
          gap: "10px",
          marginBottom: "8px",
          alignItems: "flex-start",
        }}
      >
        {isBullet && (
          <span
            style={{
              color: "var(--accent)",
              fontFamily: "'IBM Plex Mono', monospace",
              fontSize: "12px",
              marginTop: "2px",
              flexShrink: 0,
            }}
          >
            →
          </span>
        )}
        <p
          style={{
            fontSize: "13px",
            color: "var(--text)",
            lineHeight: 1.7,
            fontWeight: 300,
          }}
        >
          {text}
        </p>
      </div>
    );
  });
}

const sectionConfig: Record<string, { accent: string; tag: string; dim: string }> = {
  "Executive Summary": { accent: "var(--blue)", dim: "var(--blue-dim)", tag: "01" },
  "Key Signals":       { accent: "var(--purple)", dim: "var(--purple-dim)", tag: "02" },
  "Risks":             { accent: "var(--red)", dim: "var(--red-dim)", tag: "03" },
  "Recommended":       { accent: "var(--green)", dim: "var(--green-dim)", tag: "04" },
};

function getSectionConfig(heading: string) {
  const key = Object.keys(sectionConfig).find(k => heading.includes(k));
  return key ? sectionConfig[key] : { accent: "var(--accent)", dim: "var(--accent-dim)", tag: "—" };
}

export default function ReportCard({ report, company, competitor, elapsed }: Props) {
  const sections = parseReport(report);
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(report);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className="animate-fade-up"
      style={{
        animationDelay: "200ms",
        animationFillMode: "both",
        opacity: 0,
        background: "var(--surface)",
        border: "1px solid var(--border)",
        borderRadius: "12px",
        overflow: "hidden",
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: "20px 24px",
          borderBottom: "1px solid var(--border)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          background: "rgba(249,115,22,0.03)",
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "4px" }}>
            <span
              className="font-mono"
              style={{
                fontSize: "10px",
                color: "var(--accent)",
                letterSpacing: "0.15em",
                fontWeight: 500,
              }}
            >
              INTELLIGENCE BRIEF
            </span>
            <span
              style={{
                width: "4px",
                height: "4px",
                borderRadius: "50%",
                background: "var(--accent)",
                display: "inline-block",
              }}
            />
            <span
              className="font-mono"
              style={{ fontSize: "10px", color: "var(--text-muted)", letterSpacing: "0.1em" }}
            >
              {elapsed}s
            </span>
          </div>
          <h2
            className="font-display"
            style={{ fontSize: "20px", fontWeight: 700, color: "var(--text)", letterSpacing: "-0.01em" }}
          >
            {competitor}
          </h2>
          <p
            className="font-mono"
            style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}
          >
            Prepared for {company}
          </p>
        </div>

        <button
          onClick={handleCopy}
          className="font-mono"
          style={{
            fontSize: "11px",
            letterSpacing: "0.08em",
            color: copied ? "var(--green)" : "var(--text-muted)",
            border: `1px solid ${copied ? "rgba(16,185,129,0.3)" : "var(--border)"}`,
            background: copied ? "var(--green-dim)" : "transparent",
            borderRadius: "6px",
            padding: "8px 14px",
            cursor: "pointer",
            transition: "all 0.2s ease",
          }}
        >
          {copied ? "COPIED ✓" : "COPY"}
        </button>
      </div>

      {/* Sections */}
      <div style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "16px" }}>
        {sections.map((section, i) => {
          const cfg = getSectionConfig(section.heading);
          return (
            <div
              key={i}
              className="animate-fade-up"
              style={{
                animationDelay: `${300 + i * 100}ms`,
                animationFillMode: "both",
                opacity: 0,
                borderLeft: `3px solid ${cfg.accent}`,
                background: cfg.dim,
                borderRadius: "0 8px 8px 0",
                padding: "16px 20px",
              }}
            >
              <div
                style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "12px" }}
              >
                <span
                  className="font-mono"
                  style={{
                    fontSize: "10px",
                    color: cfg.accent,
                    letterSpacing: "0.15em",
                    fontWeight: 500,
                  }}
                >
                  {cfg.tag}
                </span>
                <span
                  className="font-display"
                  style={{
                    fontSize: "11px",
                    fontWeight: 600,
                    color: "var(--text-dim)",
                    letterSpacing: "0.1em",
                    textTransform: "uppercase",
                  }}
                >
                  {section.heading}
                </span>
              </div>
              <div>{renderContent(section.content)}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}