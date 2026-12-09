import { test } from "node:test";
import assert from "node:assert/strict";
import {
  segmentText, numbered, chunkSegments, sectionsFor, selectRelevant,
  timestampOf, formatTimestamp, stripCitations, SINGLE_PASS_CHARS,
} from "../shared/text.js";

const para = (n, word = "word") => Array.from({ length: n }, (_, i) => `${word}${i}`).join(" ") + ".";

test("short paragraphs are merged into one passage", () => {
  assert.deepEqual(segmentText("One.\n\nTwo.\n\nThree."), ["One.\n\nTwo.\n\nThree."]);
});

test("passages stay near the target size and keep all text", () => {
  const text = Array.from({ length: 40 }, (_, i) => para(30, `p${i}w`)).join("\n\n");
  const segs = segmentText(text);
  assert.ok(segs.length > 5);
  assert.ok(segs.every((s) => s.length <= 1200), "no passage is huge");
  assert.equal(segs.join(" ").replace(/\s+/g, " "), text.replace(/\s+/g, " "));
});

test("a giant line without punctuation is still split", () => {
  const segs = segmentText(Array.from({ length: 2000 }, () => "menu").join(" "));
  assert.ok(segs.length > 5);
  assert.ok(segs.every((s) => s.length <= 1120));
});

test("segmentation is deterministic", () => {
  const text = Array.from({ length: 20 }, (_, i) => para(50, `x${i}`)).join("\n\n");
  assert.deepEqual(segmentText(text), segmentText(text));
});

test("numbered() labels passages from an offset", () => {
  assert.equal(numbered(["a", "b"], 4), "[5] a\n\n[6] b");
});

test("chunkSegments keeps order and start indexes", () => {
  const segs = Array.from({ length: 10 }, (_, i) => "x".repeat(100) + i);
  const chunks = chunkSegments(segs, 350);
  assert.deepEqual(chunks.map((c) => c.start), [0, 3, 6, 9]);
  assert.deepEqual(chunks.flatMap((c) => c.segs), segs);
});

test("sectionsFor is 1 for normal texts and >1 for long ones", () => {
  assert.equal(sectionsFor("Short text."), 1);
  const long = Array.from({ length: 600 }, (_, i) => para(80, `s${i}`)).join("\n\n");
  assert.ok(long.length > SINGLE_PASS_CHARS);
  assert.ok(sectionsFor(long) > 1);
});

test("selectRelevant favours passages matching the question and keeps ids", () => {
  const segs = ["Cats are small mammals.", "The stock market fell sharply on Monday.", "Dogs are loyal.", "Markets recovered by Friday."];
  const out = selectRelevant(segs, "What happened to the stock market?", 70);
  assert.match(out, /\[2\] The stock market fell/);
  assert.doesNotMatch(out, /Cats/);
});

test("video timestamps are parsed and formatted", () => {
  assert.equal(timestampOf("[1:05] hello"), 65);
  assert.equal(timestampOf("[1:02:03] hello"), 3723);
  assert.equal(timestampOf("no stamp"), null);
  assert.equal(formatTimestamp(65), "1:05");
  assert.equal(formatTimestamp(3723), "1:02:03");
});

test("stripCitations removes [n], [n, m] and [S1]", () => {
  assert.equal(stripCitations("Fact one [3]. Fact two [3, 7]. Source fact [S1, S2]."), "Fact one. Fact two. Source fact.");
});
