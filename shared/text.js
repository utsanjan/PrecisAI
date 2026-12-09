// Text utilities shared by the API (api/) and the browser app (src/).
// Both sides must split text the same way so passage numbers like [12]
// in a summary point at the same passage everywhere.

export const MAX_TEXT_CHARS = 400_000; // ~70k words: longer input is cut here
export const SINGLE_PASS_CHARS = 250_000; // above this (~40k words), summarize in sections
export const CHUNK_CHARS = 125_000; // size of one section
const SEGMENT_CHARS = 700; // size of one citable passage

/** Splits text into passages of roughly SEGMENT_CHARS, on paragraph and sentence boundaries. */
export function segmentText(text = "") {
  const paras = String(text)
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const out = [];
  let cur = "";
  const flush = () => {
    if (cur) out.push(cur);
    cur = "";
  };

  for (const p of paras) {
    if (p.length > SEGMENT_CHARS * 1.6) {
      flush();
      for (const piece of splitLong(p)) out.push(piece);
    } else if (cur && cur.length + p.length + 2 > SEGMENT_CHARS) {
      flush();
      cur = p;
    } else {
      cur = cur ? `${cur}\n\n${p}` : p;
    }
  }
  flush();
  return out;
}

function splitLong(p) {
  const sentences = p.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) || [p];
  const out = [];
  let buf = "";
  for (let s of sentences) {
    // A "sentence" with no punctuation (e.g. a menu or raw transcript) is cut at spaces.
    while (s.length > SEGMENT_CHARS * 1.6) {
      const cut = s.lastIndexOf(" ", SEGMENT_CHARS) > 0 ? s.lastIndexOf(" ", SEGMENT_CHARS) : SEGMENT_CHARS;
      if (buf.trim()) out.push(buf.trim());
      buf = "";
      out.push(s.slice(0, cut).trim());
      s = s.slice(cut);
    }
    if (buf && buf.length + s.length > SEGMENT_CHARS) {
      out.push(buf.trim());
      buf = "";
    }
    buf += s;
  }
  if (buf.trim()) out.push(buf.trim());
  return out.filter(Boolean);
}

/** "[1] first passage\n\n[2] second passage", numbering from start + 1. */
export const numbered = (segs, start = 0) => segs.map((s, i) => `[${start + i + 1}] ${s}`).join("\n\n");

/** Groups consecutive passages into sections of at most maxChars. */
export function chunkSegments(segs, maxChars = CHUNK_CHARS) {
  const chunks = [];
  let cur = { start: 0, segs: [], size: 0 };
  segs.forEach((s, i) => {
    if (cur.segs.length && cur.size + s.length > maxChars) {
      chunks.push(cur);
      cur = { start: i, segs: [], size: 0 };
    }
    cur.segs.push(s);
    cur.size += s.length + 8;
  });
  if (cur.segs.length) chunks.push(cur);
  return chunks;
}

/** How many sections a text will be summarized in (1 = single pass). */
export function sectionsFor(text = "") {
  const segs = segmentText(text);
  return numbered(segs).length <= SINGLE_PASS_CHARS ? 1 : chunkSegments(segs).length;
}

const STOP = new Set(
  "a an and are as at be but by for from has have how i in is it its of on or that the this to was were what when where which who why will with does did do about into than then them they their there these those you your can could should would".split(" ")
);
const terms = (s) => (s.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []).filter((w) => !STOP.has(w));

/**
 * Picks the passages most related to `query` within `budget` characters,
 * returned in document order as "[n] passage" text.
 */
export function selectRelevant(segs, query, budget) {
  const q = new Set(terms(query));
  const scored = segs.map((s, i) => {
    const words = terms(s);
    const hits = words.filter((w) => q.has(w)).length;
    return { i, score: hits / Math.sqrt(words.length + 1) + (i < 3 ? 0.05 : 0) };
  });
  scored.sort((a, b) => b.score - a.score);
  const picked = [];
  let size = 0;
  for (const { i } of scored) {
    if (size + segs[i].length + 8 > budget) continue;
    picked.push(i);
    size += segs[i].length + 8;
  }
  return picked
    .sort((a, b) => a - b)
    .map((i) => `[${i + 1}] ${segs[i]}`)
    .join("\n\n");
}

/** Seconds from a leading "[m:ss]" or "[h:mm:ss]" video timestamp, else null. */
export function timestampOf(segment = "") {
  const m = segment.match(/^\[(\d+):(\d{2})(?::(\d{2}))?\]/);
  if (!m) return null;
  return m[3] ? +m[1] * 3600 + +m[2] * 60 + +m[3] : +m[1] * 60 + +m[2];
}

export const formatTimestamp = (sec) => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = String(Math.floor(sec % 60)).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
};

// Citations look like [3], [3, 7] or [S1] (multi-source).
export const CITATION_RE = /\[((?:S?\d+)(?:\s*[,，]\s*S?\d+)*)\]/g;
export const stripCitations = (text = "") => text.replace(/\s?\[(?:S?\d+)(?:\s*[,，]\s*S?\d+)*\]/g, "");
