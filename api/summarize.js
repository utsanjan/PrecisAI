// POST /api/summarize  ->  streamed plain-text summary (Markdown with [n] citations)
//   Single source:  { text, title?, style?, length?, language? }
//   Several:        { sources: [{ title, url, text }], mode: "combine" | "compare", style?, length?, language? }
// Long texts are condensed section by section first, then summarized as a whole.
import { readJson, sendError, httpError, requirePost, hash } from "./_http.js";
import { rateLimit, createCache } from "./_store.js";
import { streamCompletion, complete, mapLimit } from "./_ai.js";
import { normalizeOptions, summaryMessages, notesMessages, multiMessages } from "./_prompts.js";
import { respondWithStream, sendCachedText } from "./_stream.js";
import { MAX_TEXT_CHARS, SINGLE_PASS_CHARS, segmentText, numbered, chunkSegments } from "../shared/text.js";

const cache = createCache("summary", { max: 300 });
const PROMPT_OVERHEAD = 1500;
const MAX_SOURCES = 4;

const countWords = (t) => (t.trim() ? t.trim().split(/\s+/).length : 0);

export default async function handler(req, res) {
  try {
    requirePost(req);
    const body = await readJson(req);
    const opts = normalizeOptions(body);
    const multi = Array.isArray(body.sources);

    let key;
    let produce;
    if (multi) {
      const sources = body.sources.slice(0, MAX_SOURCES).map((s) => ({
        title: String(s.title || "").slice(0, 300),
        url: String(s.url || "").slice(0, 2000),
        text: String(s.text || "").trim().slice(0, MAX_TEXT_CHARS),
      }));
      if (sources.length < 2) throw httpError(400, "Add at least two sources to combine or compare.");
      if (sources.some((s) => countWords(s.text) < 20)) throw httpError(400, "One of the sources has too little text.");
      const mode = body.mode === "compare" ? "compare" : "combine";
      key = hash("multi", mode, ...sources.map((s) => s.text), opts.style, opts.length, opts.language);
      produce = (io) => summarizeMulti(sources, { ...opts, mode }, io);
    } else {
      const text = String(body.text || "").trim().slice(0, MAX_TEXT_CHARS);
      const title = String(body.title || "").slice(0, 300);
      if (countWords(text) < 20) throw httpError(400, "There isn't enough text to summarize. Add at least a few sentences.");
      key = hash("v2", text, opts.style, opts.length, opts.language);
      produce = (io) => summarizeOne({ title, text }, opts, io);
    }

    // Same content + same options -> reuse the earlier summary.
    const cached = await cache.get(key);
    if (cached) return sendCachedText(res, cached);

    await rateLimit(req, "ai", { limit: 30, windowMs: 10 * 60 * 1000 });

    const full = await respondWithStream(res, produce);
    await cache.set(key, full);
  } catch (err) {
    if (err.name === "AbortError") return res.end();
    sendError(res, err);
  }
}

/** Notes for each section of a long text, with passage numbers kept. */
async function sectionNotes({ title, segs }, signal) {
  const chunks = chunkSegments(segs);
  const results = await mapLimit(chunks, 4, (chunk, i) => {
    const passages = numbered(chunk.segs, chunk.start);
    return complete((max) => notesMessages({ title, passages, part: i + 1, total: chunks.length }, max), {
      signal,
      needChars: passages.length + PROMPT_OVERHEAD,
    });
  });
  if (signal.aborted) throw Object.assign(new Error("aborted"), { name: "AbortError" });
  const failed = results.filter((r) => !r.ok).length;
  if (failed > chunks.length / 2) throw results.find((r) => !r.ok).error;
  return results
    .map((r, i) => (r.ok ? `### Part ${i + 1} of ${chunks.length}\n${r.value.trim()}` : `### Part ${i + 1}: (unavailable)`))
    .join("\n\n");
}

async function summarizeOne({ title, text }, opts, { signal, write }) {
  const segs = segmentText(text);
  let passages = numbered(segs);
  let fromNotes = false;
  if (passages.length > SINGLE_PASS_CHARS) {
    passages = await sectionNotes({ title, segs }, signal);
    fromNotes = true;
  }
  return streamCompletion((max) => summaryMessages({ title, passages, fromNotes, ...opts }, max), write, {
    signal,
    needChars: passages.length + PROMPT_OVERHEAD,
  });
}

async function summarizeMulti(sources, opts, { signal, write }) {
  const per = Math.floor(SINGLE_PASS_CHARS / sources.length);
  // Long sources are condensed first so every source gets a fair share of the prompt.
  const prepared = await Promise.all(
    sources.map(async (s) => {
      if (s.text.length <= per) return { ...s, body: s.text };
      const notes = await sectionNotes({ title: s.title, segs: segmentText(s.text) }, signal);
      return { ...s, body: notes.replace(/\s?\[\d+(?:\s*,\s*\d+)*\]/g, "") };
    })
  );
  const size = prepared.reduce((n, s) => n + Math.min(s.body.length, per), 0);
  return streamCompletion((max) => multiMessages({ sources: prepared, ...opts }, max), write, {
    signal,
    needChars: size + PROMPT_OVERHEAD,
  });
}
