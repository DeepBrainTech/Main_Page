// Keep the location and wording of directions consistent across lessons.
export function readingSentenceInstruction(question: string, range?: string) {
  const write = (sentences: string, inline = false) => ({ key: "write", range: sentences, inline });
  switch (question) {
    case "firstIdea":
      return { key: "thinking", range: range ?? "1–2", inline: false };
    case "centralIdea":
      return undefined;
    case "connect.0":
      return write(range ?? "2–3");
    case "interpretation":
    case "compareRelationship":
      return { key: "writeLine", range: range ?? (question === "interpretation" ? "2–4" : "2–3"), inline: false };
    case "explainChoice":
    case "explainReasoning":
    case "explainOwnReasoning":
      return write("1–2", true);
    case "identifyImprovement":
    case "explainPositionChoice":
      return write("2–3", true);
    case "reflection":
      return { key: "explain", range: range ?? "2–3", inline: false };
    default:
      return range ? write(range) : undefined;
  }
}
