export type AgentStatus = "pending" | "running" | "done";

export interface AgentStatuses {
  news: AgentStatus;
  reddit: AgentStatus;
  techstack: AgentStatus;
  website: AgentStatus;
}

export interface AgentFindings {
  news: string;
  reddit: string;
  techstack: string;
  website: string;
}

export interface ReportData {
  report: string;
  company: string;
  competitor: string;
  elapsed: number;
}