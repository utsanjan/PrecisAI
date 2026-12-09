// Parses the small Markdown subset the AI is asked to use (headings, bullets,
// numbered lists, bold/italic/code and [n] citations) into plain data, so it
// can be rendered without injecting HTML and unit-tested without React.
import { stripCitations } from "../../shared/text.js";

/** -> [{ type: "h" | "p", text } | { type: "ul" | "ol", items: [text] }] */
export function parseBlocks(text = "") {
  const blocks = [];
  let list = null;
  let para = [];
  const flushPara = () => {
    if (para.length) blocks.push({ type: "p", text: para.join(" ") });
    para = [];
  };
  const flushList = () => {
    if (list) blocks.push(list);
    list = null;
  };

  for (const raw of text.split("\n")) {
    const line = raw.trim();
    let m;
    if (!line) {
      flushPara();
      flushList();
    } else if ((m = line.match(/^(#{1,4})\s+(.*)$/))) {
      flushPara();
      flushList();
      blocks.push({ type: "h", text: m[2].replace(/\*\*/g, "") });
    } else if ((m = line.match(/^[-*•]\s+(.*)$/))) {
      flushPara();
      if (list?.type !== "ul") flushList();
      list ??= { type: "ul", items: [] };
      list.items.push(m[1]);
    } else if ((m = line.match(/^\d+[.)]\s+(.*)$/))) {
      flushPara();
      if (list?.type !== "ol") flushList();
      list ??= { type: "ol", items: [] };
      list.items.push(m[1]);
    } else {
      flushList();
      para.push(line);
    }
  }
  flushPara();
  flushList();
  return blocks;
}

const INLINE_RE = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|`[^`]+`|\[(?:S?\d+)(?:\s*[,，]\s*S?\d+)*\])/g;

/** -> [{ type: "text" | "strong" | "em" | "code", text } | { type: "cite", ids: ["3", "S1"] }] */
export function parseInline(text = "") {
  return text
    .split(INLINE_RE)
    .filter((part) => part !== "" && part !== undefined)
    .map((part) => {
      if (/^\*\*[^*]+\*\*$/.test(part)) return { type: "strong", text: part.slice(2, -2) };
      if (/^\*[^*].*\*$/.test(part)) return { type: "em", text: part.slice(1, -1) };
      if (/^`[^`]+`$/.test(part)) return { type: "code", text: part.slice(1, -1) };
      if (/^\[(?:S?\d+)(?:\s*[,，]\s*S?\d+)*\]$/.test(part)) {
        return { type: "cite", ids: part.slice(1, -1).split(/\s*[,，]\s*/) };
      }
      return { type: "text", text: part };
    });
}

/** Plain text for copying and text-to-speech: no Markdown marks, no citations. */
export const stripMarkdown = (text = "") =>
  stripCitations(text)
    .replace(/^#{1,4}\s+/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*\s][^*]*)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^[-*•]\s+/gm, "• ");
