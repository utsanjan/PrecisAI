import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBlocks, parseInline, stripMarkdown } from "../src/lib/markdown.js";

test("parses headings, bullets, numbered lists and paragraphs", () => {
  const blocks = parseBlocks("## Key takeaways\n1. First\n2. Second\n\n- A\n- B\n\nClosing **line**.");
  assert.deepEqual(blocks, [
    { type: "h", text: "Key takeaways" },
    { type: "ol", items: ["First", "Second"] },
    { type: "ul", items: ["A", "B"] },
    { type: "p", text: "Closing **line**." },
  ]);
});

test("switching list type starts a new list", () => {
  const blocks = parseBlocks("- a\n1. b");
  assert.deepEqual(blocks.map((b) => b.type), ["ul", "ol"]);
});

test("inline bold, italic, code and citations", () => {
  assert.deepEqual(parseInline("A **bold** and *it* `x` claim [3, 7] [S2]."), [
    { type: "text", text: "A " },
    { type: "strong", text: "bold" },
    { type: "text", text: " and " },
    { type: "em", text: "it" },
    { type: "text", text: " " },
    { type: "code", text: "x" },
    { type: "text", text: " claim " },
    { type: "cite", ids: ["3", "7"] },
    { type: "text", text: " " },
    { type: "cite", ids: ["S2"] },
    { type: "text", text: "." },
  ]);
});

test("plain brackets that aren't citations stay text", () => {
  assert.deepEqual(parseInline("See [note] here"), [{ type: "text", text: "See [note] here" }]);
});

test("stripMarkdown gives clean text for copy and speech", () => {
  assert.equal(stripMarkdown("## Title\n- **Bold** point [2]\n- *soft* `code`"), "Title\n• Bold point\n• soft code");
});
