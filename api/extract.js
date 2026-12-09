// POST /api/extract  { url }  ->  { kind, title, url, site, publishedTime, text, words }
// Web pages and online PDFs: Jina Reader (free; JINA_API_KEY optional for higher
// limits). If Jina refuses or fails, web pages are fetched and read directly.
// YouTube videos: timestamped transcript from Supadata (free plan, needs
// SUPADATA_API_KEY), title from YouTube's public oEmbed endpoint.
import { readJson, sendJson, sendError, httpError, requirePost } from "./_http.js";
import { rateLimit, createCache } from "./_store.js";
import { MAX_TEXT_CHARS, formatTimestamp } from "../shared/text.js";

const cache = createCache("extract", { max: 200, ttlMs: 6 * 60 * 60 * 1000 });

const YOUTUBE_HOSTS = ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "music.youtube.com"];
const countWords = (t) => (t.trim() ? t.trim().split(/\s+/).length : 0);

export default async function handler(req, res) {
  try {
    requirePost(req);
    const { url } = await readJson(req);

    let parsed;
    try {
      parsed = new URL(String(url || "").trim());
    } catch {
      throw httpError(400, "Please enter a valid URL.");
    }
    if (!["http:", "https:"].includes(parsed.protocol)) {
      throw httpError(400, "Only http and https links are supported.");
    }

    const cached = await cache.get(parsed.href);
    if (cached) return sendJson(res, 200, { ...cached, cached: true });

    await rateLimit(req, "extract", { limit: 40, windowMs: 10 * 60 * 1000 });

    const result = YOUTUBE_HOSTS.includes(parsed.hostname) ? await youtubeTranscript(parsed) : await readPageWithFallback(parsed);
    await cache.set(parsed.href, result);
    sendJson(res, 200, result);
  } catch (err) {
    sendError(res, err);
  }
}

// --- Web pages and PDFs -----------------------------------------------------------

async function readPageWithFallback(parsed) {
  try {
    return await readPage(parsed);
  } catch (err) {
    // Not enough text is a real answer about the page, not a reader failure.
    if (err.status === 422) throw err;
    try {
      return await readDirect(parsed);
    } catch (directErr) {
      console.error("[extract] reader:", err.message, "| direct:", directErr.message);
      throw err.status === 429 || directErr.status === 422 ? directErr : err;
    }
  }
}

async function readPage(parsed) {
  const headers = { Accept: "application/json", "X-Return-Format": "text" };
  if (process.env.JINA_API_KEY) headers.Authorization = `Bearer ${process.env.JINA_API_KEY}`;
  const readerRes = await fetch(`https://r.jina.ai/${parsed.href}`, { headers, signal: AbortSignal.timeout(25000) });
  const body = await readerRes.json().catch(() => null);
  const data = body?.data;
  if (!readerRes.ok || !data) {
    throw httpError(502, `Couldn't open that page (status ${readerRes.status}). It may block automated readers.`);
  }

  const text = String(data.content || data.text || "").replace(/\n{3,}/g, "\n\n").trim();
  const words = countWords(text);
  if (words < 40) {
    throw httpError(
      422,
      "That page doesn't contain enough readable text to summarize. If it's behind a login or paywall, copy the article and use the Text tab."
    );
  }
  const finalUrl = data.url || parsed.href;
  return {
    kind: /\.pdf$/i.test(parsed.pathname) || /arxiv\.org\/pdf\//.test(parsed.href) ? "pdf" : "article",
    title: (data.title || "").trim() || parsed.hostname,
    url: finalUrl,
    site: new URL(finalUrl).hostname.replace(/^www\./, ""),
    publishedTime: data.publishedTime || null,
    text: text.slice(0, MAX_TEXT_CHARS),
    words,
    truncated: text.length > MAX_TEXT_CHARS,
  };
}

// --- Direct fallback: fetch the page and keep its readable text ----------------------

const PRIVATE_HOST = /^(localhost|.*\.local|.*\.internal|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|\[?::1\]?|\[?f[cd][0-9a-f]{2}:)/i;
const MAX_HTML = 1_500_000;

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", mdash: "—", ndash: "–", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“" };
const decode = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : " ";
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
const textOf = (html) => decode(html.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const meta = (html, name) =>
  html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]*content=["']([^"']+)["']`, "i"))?.[1] ||
  html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${name}["']`, "i"))?.[1];

/** Exported for tests: HTML -> { title, publishedTime, text }. */
export function htmlToArticle(html) {
  const title = decode(meta(html, "og:title") || html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "").trim();
  const publishedTime = meta(html, "article:published_time") || null;
  let body = html.replace(/<!--[\s\S]*?-->/g, " ");
  for (const tag of ["script", "style", "noscript", "svg", "nav", "header", "footer", "aside", "form", "iframe", "button", "figure"]) {
    body = body.replace(new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}>`, "gi"), " ");
  }
  const main = body.match(/<article\b[\s\S]*<\/article>/i)?.[0] || body.match(/<main\b[\s\S]*<\/main>/i)?.[0] || body;
  const blocks = [...main.matchAll(/<(h[1-6]|p|li|blockquote|pre|td)\b[^>]*>([\s\S]*?)<\/\1>/gi)]
    .map((m) => textOf(m[2]))
    .filter((t) => t.length > 1);
  // Pages without <p> tags (e.g. plain <font>/<br> layouts): fall back to all text.
  const text = blocks.join(" ").split(/\s+/).length >= 40 ? blocks.join("\n\n") : textOf(main);
  return { title, publishedTime, text };
}

async function readDirect(parsed) {
  if (PRIVATE_HOST.test(parsed.hostname)) throw httpError(400, "That address isn't publicly reachable.");
  const res = await fetch(parsed.href, {
    redirect: "follow",
    signal: AbortSignal.timeout(15000),
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; PrecisAI/1.0; +https://precisai.vercel.app)",
      Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
    },
  });
  if (!res.ok) throw httpError(502, `Couldn't open that page (status ${res.status}).`);
  if (!/html|xml/i.test(res.headers.get("content-type") || "")) {
    throw httpError(502, "Couldn't read that file type directly. Try again in a minute.");
  }
  const html = (await res.text()).slice(0, MAX_HTML);
  const { title, publishedTime, text } = htmlToArticle(html);
  const words = countWords(text);
  if (words < 40) {
    throw httpError(422, "That page doesn't contain enough readable text to summarize. If it's behind a login or paywall, copy the article and use the Text tab.");
  }
  const finalUrl = res.url || parsed.href;
  return {
    kind: "article",
    title: title || parsed.hostname,
    url: finalUrl,
    site: new URL(finalUrl).hostname.replace(/^www\./, ""),
    publishedTime,
    text: text.slice(0, MAX_TEXT_CHARS),
    words,
    truncated: text.length > MAX_TEXT_CHARS,
  };
}

// --- YouTube -----------------------------------------------------------------------

const PASTE_HINT =
  "On the video, open the description, click “Show transcript”, copy it, and paste it into the Text tab.";

async function youtubeTranscript(parsed) {
  const apiKey = process.env.SUPADATA_API_KEY;
  if (!apiKey) {
    throw httpError(422, `YouTube transcripts aren't set up on this server yet. ${PASTE_HINT}`, { code: "youtube" });
  }

  const [meta, pieces] = await Promise.all([
    fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(parsed.href)}`)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
    fetchSupadata(parsed.href, apiKey),
  ]);

  const text = timestampedParagraphs(pieces);
  const words = countWords(text.replace(/\[\d+(?::\d{2}){1,2}\]/g, ""));
  if (words < 40) {
    throw httpError(422, `This video doesn't have a usable transcript. ${PASTE_HINT}`, { code: "youtube" });
  }
  return {
    kind: "video",
    title: meta?.title || "YouTube video",
    url: parsed.href,
    site: meta?.author_name ? `YouTube · ${meta.author_name}` : "YouTube",
    publishedTime: null,
    text: text.slice(0, MAX_TEXT_CHARS),
    words,
    truncated: text.length > MAX_TEXT_CHARS,
  };
}

/** Groups transcript pieces into ~550-character paragraphs, each starting with "[m:ss]". */
function timestampedParagraphs(pieces) {
  const paras = [];
  let cur = null;
  for (const p of pieces) {
    const t = String(p.text || "").replace(/\s+/g, " ").trim();
    if (!t) continue;
    if (!cur || cur.text.length > 550) {
      if (cur) paras.push(cur);
      cur = { start: Math.floor((p.offset || 0) / 1000), text: "" };
    }
    cur.text += (cur.text ? " " : "") + t;
  }
  if (cur) paras.push(cur);
  return paras.map((p) => `[${formatTimestamp(p.start)}] ${p.text}`).join("\n\n");
}

async function fetchSupadata(videoUrl, apiKey) {
  const headers = { "x-api-key": apiKey };
  const res = await fetch(
    `https://api.supadata.ai/v1/transcript?text=false&mode=native&url=${encodeURIComponent(videoUrl)}`,
    { headers }
  );
  let data = await res.json().catch(() => ({}));

  // Long videos are processed as a background job: poll until it finishes (~50s max).
  if (res.status === 202 && data.jobId) {
    for (let i = 0; i < 25; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      const poll = await fetch(`https://api.supadata.ai/v1/transcript/${data.jobId}`, { headers });
      data = await poll.json().catch(() => ({}));
      if (data.status === "completed") break;
      if (data.status === "failed") throw httpError(502, `Couldn't get this video's transcript. ${PASTE_HINT}`, { code: "youtube" });
    }
    if (data.status !== "completed") throw httpError(504, "The transcript is taking too long. Please try again in a minute.");
  } else if (res.status === 402 || res.status === 429) {
    throw httpError(429, `The free YouTube transcript allowance is used up for now. ${PASTE_HINT}`, { code: "youtube" });
  } else if (!res.ok) {
    console.error("[supadata]", res.status, data?.message || data?.error);
    throw httpError(502, `Couldn't get this video's transcript. ${PASTE_HINT}`, { code: "youtube" });
  }

  const content = data.content;
  if (Array.isArray(content)) return content;
  // Plain-text fallback (no timings available).
  return String(content || "")
    .split(/(?<=[.!?])\s+/)
    .map((text) => ({ text, offset: 0 }));
}
