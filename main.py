from agent.graph import build_graph


def run(company: str, competitor: str):
    graph = build_graph()

    print("=" * 60)
    print("   COMPETITOR INTELLIGENCE AGENT")
    print("=" * 60)

    result = graph.invoke({
        "company": company,
        "competitor": competitor,
        "news_findings": "",
        "reddit_findings": "",
        "tech_stack_findings": "",
        "website_changes": "",
        "final_report": "",
        "start_time": 0.0,
    })

    print("\n" + "=" * 60)
    print("   FINAL REPORT")
    print("=" * 60)
    print(result["final_report"])


if __name__ == "__main__":
    run(
        company="",
        competitor=""
    )