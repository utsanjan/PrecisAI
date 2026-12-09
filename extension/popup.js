import { APP_URL, API_URL } from "./config.js";

const LANGUAGES = [
  "English", "Hindi", "Bengali", "Spanish", "French", "German", "Portuguese", "Italian",
  "Chinese (Simplified)", "Japanese", "Korean", "Arabic", "Russian", "Indonesian", "Turkish",
];

const $ = (id) => document.getElementById(id);
const styleSel = $("style");
const langSel = $("language");
const statusEl = $("status");
const summaryEl = $("summary");

for (const name of LANGUAGES) langSel.append(new Option(name, name));

const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
$("page-title").textContent = tab?.title || "";

const saved = await chrome.storage.local.get(["style", "language"]);
if (saved.style) styleSel.value = saved.style;
if (saved.language) langSel.value = saved.language;
const remember = () => chrome.storage.local.set({ style: styleSel.value, language: langSel.value });
styleSel.onchange = langSel.onchange = remember;

const isWebPage = /^https?:/.test(tab?.url || "");
if (!isWebPage) {
  $("summarize").disabled = true;
  statusEl.textContent = "Open an article or YouTube video to summarize it.";
}

$("open").onclick = () =>
  chrome.tabs.create({ url: isWebPage ? `${APP_URL}/?url=${encodeURIComponent(tab.url)}` : APP_URL });

const stripCites = (t) => t.replace(/\s?\[(?:S?\d+)(?:\s*,\s*S?\d+)*\]/g, "");

// Render the small Markdown subset safely (textContent only, no innerHTML).
function render(text) {
  text = stripCites(text);
  summaryEl.replaceChildren();
  let list = null;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) { list = null; continue; }
    const heading = line.match(/^#{1,4}\s+(.*)/);
    const bullet = line.match(/^(?:[-*•]|\d+[.)])\s+(.*)/);
    if (heading) {
      list = null;
      const h = document.createElement("h3");
      h.textContent = heading[1].replace(/\*\*/g, "");
      summaryEl.append(h);
    } else if (bullet) {
      if (!list) summaryEl.append((list = document.createElement("ul")));
      const li = document.createElement("li");
      li.textContent = bullet[1].replace(/\*\*/g, "");
      list.append(li);
    } else {
      list = null;
      const p = document.createElement("p");
      p.textContent = line.replace(/\*\*/g, "");
      summaryEl.append(p);
    }
  }
}

async function post(path, body) {
  const res = await fetch(`${API_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Request failed (${res.status}).`);
  }
  return res;
}

let lastSummary = "";
$("summarize").onclick = async () => {
  $("summarize").disabled = true;
  summaryEl.hidden = true;
  $("copy").hidden = true;
  statusEl.textContent = "Reading the page…";
  try {
    const article = await (await post("/api/extract", { url: tab.url })).json();
    statusEl.textContent = "Writing your summary…";
    const res = await post("/api/summarize", {
      text: article.text,
      title: article.title,
      style: styleSel.value,
      length: "medium",
      language: langSel.value,
    });
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let text = "";
    summaryEl.hidden = false;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      text += decoder.decode(value, { stream: true });
      statusEl.textContent = "";
      render(text);
    }
    lastSummary = text;
    $("copy").hidden = false;
  } catch (err) {
    statusEl.textContent = err.message;
  } finally {
    $("summarize").disabled = false;
  }
};

$("copy").onclick = async () => {
  await navigator.clipboard.writeText(stripCites(lastSummary).replace(/^#{1,4}\s+/gm, "").replace(/\*\*/g, ""));
  $("copy").textContent = "Copied!";
  setTimeout(() => ($("copy").textContent = "Copy"), 2000);
};
