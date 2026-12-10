// Client for the PrecisAI API.
// In development the API runs inside the Vite dev server (same origin). Production
// builds use the Cloudflare Worker below; set VITE_API_BASE to point a build elsewhere.
const PRODUCTION_API = "https://precisai-api.utsanjan.workers.dev";
const env = import.meta.env || {};
export const API_BASE = String(env.VITE_API_BASE || (env.PROD ? PRODUCTION_API : "")).replace(/\/$/, "");

const NOT_CONNECTED = "The PrecisAI API isn't reachable. Check that the API is running.";

async function errorFrom(res) {
  const data = await res.json().catch(() => ({}));
  const fallback = res.status === 404 && !API_BASE ? NOT_CONNECTED : `Request failed (status ${res.status}).`;
  const err = new Error(data.error || fallback);
  err.status = res.status;
  err.code = data.code;
  return err;
}

export async function extractUrl(url, signal) {
  const res = await fetch(`${API_BASE}/api/extract`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
    signal,
  });
  if (!res.ok) throw await errorFrom(res);
  return res.json();
}

// POSTs JSON and calls onText(fullTextSoFar) as the streamed answer arrives.
export async function streamPost(path, body, onText, signal) {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) throw await errorFrom(res);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
    onText(text);
  }
  text += decoder.decode();
  if (!text.trim()) throw new Error("The AI returned an empty answer. Please try again.");
  onText(text);
  return text;
}
