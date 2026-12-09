import { test } from "node:test";
import assert from "node:assert/strict";
import { encodeShare, decodeShare } from "../src/lib/share.js";

test("share tokens round-trip a summary", async () => {
  const item = {
    title: "Alan Turing",
    url: "https://en.wikipedia.org/wiki/Alan_Turing",
    site: "en.wikipedia.org",
    summary: "## Key takeaways\n1. Turing machine [2]\n2. Enigma [5]",
    style: "takeaways",
    language: "Hindi",
    kind: "article",
  };
  const token = await encodeShare(item);
  assert.match(token, /^[\w-]+$/, "URL-safe");
  const back = await decodeShare(token);
  for (const key of ["title", "url", "site", "summary", "style", "language", "kind"]) {
    assert.equal(back[key], item[key], key);
  }
  assert.equal(back.shared, true);
});

test("multi-source shares keep their sources", async () => {
  const token = await encodeShare({
    title: "A vs B",
    summary: "They differ [S1, S2].",
    kind: "multi",
    mode: "compare",
    sources: [{ title: "A", url: "https://a.example" }, { title: "B", url: "https://b.example" }],
  });
  const back = await decodeShare(token);
  assert.equal(back.mode, "compare");
  assert.deepEqual(back.sources, [{ title: "A", url: "https://a.example" }, { title: "B", url: "https://b.example" }]);
});

test("long summaries still encode", async () => {
  const summary = "- point [1]\n".repeat(3000);
  assert.equal((await decodeShare(await encodeShare({ title: "t", summary }))).summary, summary);
});

test("invalid tokens decode to null", async () => {
  assert.equal(await decodeShare("not-a-real-token"), null);
});
