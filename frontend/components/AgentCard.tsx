import { AgentStatus } from "@/types";

interface Props {
  label: string;
  description: string;
  icon: string;
  status: AgentStatus;
  findings?: string;
  index: number;
}

const statusLabel: Record<AgentStatus, string> = {
  pending: "STANDBY",
  running: "SCANNING",
  done: "COMPLETE",
};

export default function AgentCard({ label, description, icon, status, findings, index }: Props) {
  const isRunning = status === "running";
  const isDone = status === "done";

  return (
    <div
      className={`animate-fade-up`}
      style={{ animationDelay: `${index * 80}ms`, animationFillMode: "both", opacity: 0 }}
    >
      <div
        style={{
          background: isDone ? "rgba(16,185,129,0.04)" : isRunning ? "rgba(249,115,22,0.04)" : "var(--surface)",
          border: `1px solid ${isDone ? "rgba(16,185,129,0.2)" : isRunning ? "rgba(249,115,22,0.3)" : "var(--border)"}`,
          borderRadius: "10px",
          padding: "16px",
          transition: "all 0.4s ease",
          position: "relative",
          overflow: "hidden",
        }}
        className={isRunning ? "agent-scanning" : ""}
      >
        {/* Top row */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "6px" }}>
          <span style={{ fontSize: "16px" }}>{icon}</span>
          <span
            className="font-display"
            style={{ fontSize: "13px", fontWeight: 600, color: "var(--text)", letterSpacing: "0.02em" }}
          >
            {label}
          </span>
          <span
            className="font-mono"
            style={{
              marginLeft: "auto",
              fontSize: "10px",
              fontWeight: 500,
              letterSpacing: "0.1em",
              color: isDone ? "var(--green)" : isRunning ? "var(--amber)" : "var(--text-muted)",
            }}
          >
            {statusLabel[status]}
          </span>
          <span
            style={{
              width: "7px",
              height: "7px",
              borderRadius: "50%",
              flexShrink: 0,
            }}
            className={`dot-${status}`}
          />
        </div>

        {/* Description */}
        <p
          className="font-mono"
          style={{ fontSize: "11px", color: "var(--text-muted)", lineHeight: 1.5 }}
        >
          {description}
        </p>

        {/* Expandable findings */}
        {isDone && findings && (
          <details style={{ marginTop: "10px" }}>
            <summary
              className="font-mono"
              style={{
                fontSize: "11px",
                color: "var(--accent)",
                cursor: "pointer",
                listStyle: "none",
                display: "flex",
                alignItems: "center",
                gap: "6px",
              }}
            >
              <span style={{ fontSize: "9px" }}>▶</span> VIEW RAW FINDINGS
            </summary>
            <pre
              style={{
                marginTop: "10px",
                fontSize: "10px",
                color: "var(--text-dim)",
                whiteSpace: "pre-wrap",
                background: "rgba(0,0,0,0.3)",
                border: "1px solid var(--border)",
                borderRadius: "6px",
                padding: "10px",
                maxHeight: "160px",
                overflowY: "auto",
                lineHeight: 1.6,
                fontFamily: "'IBM Plex Mono', monospace",
                overflowWrap: "anywhere",
                wordBreak: "break-all",
              }}
            >
              {findings.slice(0, 900)}{findings.length > 900 ? "\n\n[truncated...]" : ""}
            </pre>
          </details>
        )}
      </div>
    </div>
  );
}