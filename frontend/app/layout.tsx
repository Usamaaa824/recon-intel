import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RECON — AI Competitive Intelligence",
  description: "Automated competitor research powered by LangGraph, 4 MCP servers, and Groq.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=Syne:wght@400;600;700;800&family=IBM+Plex+Sans:wght@300;400;500&display=swap" rel="stylesheet" />
      </head>
      <body>
        <div id="root-content">
          {children}
        </div>
      </body>
    </html>
  );
}