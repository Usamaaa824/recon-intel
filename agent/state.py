from typing_extensions import TypedDict


class AgentState(TypedDict):
    # --- inputs ---
    company: str        # the company WE are (e.g. "Stripe")
    competitor: str     # the competitor we're researching (e.g. "PayPal")

    # --- each agent writes to its own key ---
    news_findings: str
    reddit_findings: str
    tech_stack_findings: str
    website_changes: str

    # --- final output ---
    final_report: str
    # NEW — tracks when the run started so we can report total time
    start_time: float