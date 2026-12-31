// Store only editor formatting, never restore arbitrary HTML from a saved draft.
type Part = string | { tag: string; size?: string; children: Part[] };
const tags = new Set(["B", "STRONG", "I", "EM", "U", "DIV", "BR", "P", "UL", "OL", "LI", "FONT"]);

export function serializeDraft(content: Node[]) {
  function encode(node: Node, depth: number): Part {
    if (!(node instanceof HTMLElement) || depth > 30) return node.textContent ?? "";
    return {
      tag: tags.has(node.tagName) ? node.tagName : "SPAN",
      size: node.getAttribute("size") ?? undefined,
      children: Array.from(node.childNodes, child => encode(child, depth + 1)),
    };
  }
  return content.length ? JSON.stringify(content.map(node => encode(node, 0))) : "";
}

export function restoreDraft(formatting?: string): Node[] {
  if (!formatting) return [];
  function decode(part: Part, depth: number): Node {
    if (typeof part === "string") return document.createTextNode(part);
    if (depth > 30 || !Array.isArray(part.children)) throw new Error("Invalid draft");
    const element = document.createElement(tags.has(part.tag) ? part.tag : "span");
    if (part.tag === "FONT" && part.size && /^[2-5]$/.test(part.size)) element.setAttribute("size", part.size);
    element.append(...part.children.map(child => decode(child, depth + 1)));
    return element;
  }
  try {
    return (JSON.parse(formatting) as Part[]).map(part => decode(part, 0));
  } catch {
    return [];
  }
}
