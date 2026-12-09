// Summary history, kept in the browser's localStorage.
import { API_BASE } from "./api";

const KEY = "precisai.history";
const LEGACY_KEY = "articles"; // { url, summary }[] from the original app
const MAX_ITEMS = 50;
const MAX_STORED_TEXT = 60000; // keep enough source text for follow-up questions and citations

export function loadHistory() {
  try {
    const items = JSON.parse(localStorage.getItem(KEY) || "null");
    if (Array.isArray(items)) return items;

    const legacy = JSON.parse(localStorage.getItem(LEGACY_KEY) || "[]");
    const migrated = (Array.isArray(legacy) ? legacy : [])
      .filter((a) => a?.url && a?.summary)
      .map((a, i) => ({
        id: `legacy-${i}`,
        kind: "article",
        url: a.url,
        title: hostOf(a.url) || a.url,
        site: hostOf(a.url),
        summary: a.summary,
        style: "tldr",
        length: "medium",
        language: "English",
        createdAt: Date.now() - i,
      }));
    saveHistory(migrated);
    localStorage.removeItem(LEGACY_KEY);
    return migrated;
  } catch {
    return [];
  }
}

export function saveHistory(items) {
  let list = items.slice(0, MAX_ITEMS).map((it) => ({ ...it, text: it.text?.slice(0, MAX_STORED_TEXT) }));
  // If storage is full, drop the source text of the oldest items, then the items.
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
      return;
    } catch {
      const idx = list.findLastIndex((it) => it.text);
      if (idx > 0) list[idx] = { ...list[idx], text: undefined };
      else list = list.slice(0, -1);
    }
  }
}

export function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** Site icon through our own proxy (see api/favicon.js). */
export const faviconUrl = (urlOrHost) => {
  const host = /^https?:/.test(urlOrHost || "") ? hostOf(urlOrHost) : urlOrHost;
  return host ? `${API_BASE}/api/favicon?domain=${encodeURIComponent(host)}` : null;
};
