"""Assessment criteria for the short responses in the reading curriculum."""

CRITERIA = {
    "example": "Identify an example from the matching activity.",
    "idea": "Explain the idea the example illustrates.",
    "connection": "Connect the example to the central idea.",
    "detail": "Use a relevant detail from the passage.",
    "prediction": "Explain why a correction must make testable predictions.",
    "risk": "Explain how an experiment might show the correction is wrong.",
    "failures": "Explain how omitting failures distorts the results.",
    "records": "Explain why a complete record matters.",
    "limits": "Explain why the evidence is limited.",
    "trial": "Relate a trial year to the strength of the evidence.",
    "views": "Distinguish the two views of energy.",
    "solution": "Explain how identifying what is missing helps solve the problem.",
    "shape": "Explain why matching shapes are a clue, not proof.",
    "ocean": "Identify one kind of evidence from the ocean floor.",
    "test": "Explain why predictions that could fail make this evidence stronger.",
    "unknown": "Identify what is hidden or unknown.",
    "cost": "Describe what could happen if the decision is wrong.",
    "trip": "Explain what one successful trip demonstrates.",
    "reliability": "Explain what a city must know before relying on the plan.",
    "observation": "Explain what one salinity measurement can show.",
    "cause": "Explain why one measurement cannot establish the cause of the change.",
    "strong": "Explain why calling a material strong is insufficient.",
    "forces": "Describe what the author suggests specifying about forces instead.",
    "research": "Explain what geography and research can show.",
    "values": "Explain what research cannot decide about values, rights or fairness.",
}

FOLLOW_UP = ("example", "idea", "connection", "detail")
REASONING = {
    "1.1": ("prediction", "risk", "detail"),
    "1.2": ("failures", "records", "detail"),
    "1.3": ("limits", "trial", "detail"),
    "2.1": ("views", "solution", "detail"),
    "2.2": ("shape", "ocean", "test"),
    "2.3": ("unknown", "cost", "detail"),
    "2.4": ("trip", "reliability", "detail"),
    "2.5": ("observation", "cause", "detail"),
    "2.6": ("strong", "forces", "detail"),
    "2.7": ("research", "values", "detail"),
}
