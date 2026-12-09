// Resolves citations like [3] or [S1] in a summary to the passage or source
// they point at, with a link that opens the original at that spot.
import { segmentText, timestampOf, formatTimestamp } from "../../shared/text.js";

const cache = new Map(); // text -> segments (small LRU)
function segmentsOf(text) {
  if (cache.has(text)) return cache.get(text);
  const segs = segmentText(text);
  cache.set(text, segs);
  if (cache.size > 6) cache.delete(cache.keys().next().value);
  return segs;
}

// Text fragment link: opens the page scrolled to and highlighting the passage
// (Chrome, Edge, Safari; other browsers just open the page).
function textFragmentUrl(url, passage) {
  const words = passage.replace(/[#*_`>[\]()]/g, " ").split(/\s+/).filter((w) => w.length > 1).slice(0, 6);
  if (words.length < 3) return url;
  const enc = (s) => encodeURIComponent(s).replace(/-/g, "%2D").replace(/,/g, "%2C");
  return `${url.split("#")[0]}#:~:text=${enc(words.join(" "))}`;
}

function videoAt(url, seconds) {
  try {
    const u = new URL(url);
    u.searchParams.set("t", `${seconds}s`);
    return u.href;
  } catch {
    return url;
  }
}

/** Whether citations in this item can be shown (shared links carry no source text). */
export const canShowCitations = (item) => Boolean(item.text || item.sources?.length);

/**
 * -> { id, label, title?, passage?, href?, hrefLabel? } or null when unknown.
 * label is what the badge shows: "3", "12:34" for video, or "S1".
 */
export function resolveCitation(item, id) {
  if (/^S\d+$/.test(id)) {
    const src = item.sources?.[Number(id.slice(1)) - 1];
    return src ? { id, label: id, title: src.title, href: src.url, hrefLabel: "Open source" } : null;
  }
  const n = Number(id);
  if (!item.text || !n) return null;
  const seg = segmentsOf(item.text)[n - 1];
  if (!seg) return { id, label: String(n), passage: null, href: item.url, hrefLabel: item.url ? "Open source" : null };

  if (item.kind === "video") {
    const t = timestampOf(seg);
    return {
      id,
      label: t !== null ? formatTimestamp(t) : String(n),
      passage: seg.replace(/^\[[\d:]+\]\s*/, ""),
      href: item.url && t !== null ? videoAt(item.url, t) : item.url,
      hrefLabel: t !== null ? `Watch at ${formatTimestamp(t)}` : "Open video",
    };
  }
  return {
    id,
    label: String(n),
    passage: seg,
    href: item.url && item.kind === "article" ? textFragmentUrl(item.url, seg) : item.url,
    hrefLabel: item.url ? "Open at this passage" : null,
  };
}
