// AI provider chain with retries, fallback and streaming.
// Every provider speaks the OpenAI-compatible chat completions API.
import { httpError } from "./_http.js";

// Tried in order; providers without a key are skipped.
function providers(env = process.env) {
  return [
    {
      name: "Groq",
      apiKey: env.GROQ_API_KEY,
      model: env.GROQ_MODEL || "openai/gpt-oss-20b",
      baseUrl: "https://api.groq.com/openai/v1",
      // Groq's free tier allows ~8k tokens/minute: only send it shorter prompts.
      maxChars: 20000,
      // Summaries don't need long hidden "thinking"; keeping it low is much faster.
      extra: { reasoning_effort: "low" },
    },
    {
      name: "OpenRouter",
      apiKey: env.OPENROUTER_API_KEY,
      // Comma-separated list: OpenRouter falls back to the next model by itself.
      model: env.OPENROUTER_MODEL || "nvidia/nemotron-3.5-super-vl:free,google/gemma-4-31b-it:free",
      baseUrl: "https://openrouter.ai/api/v1",
      extra: { reasoning: { effort: "low", exclude: true } },
    },
    {
      name: "Z.ai",
      apiKey: env.ZAI_API_KEY,
      model: env.ZAI_MODEL || "glm-4.5-flash",
      baseUrl: env.ZAI_BASE_URL || "https://api.z.ai/api/paas/v4",
      extra: { thinking: { type: "disabled" } },
    },
  ].filter((p) => p.apiKey);
}

const DEFAULT_MAX_CHARS = 120_000;

/**
 * Streams a chat completion, trying each provider until one starts answering.
 * `buildMessages(maxChars)` returns the messages, trimming the source text to
 * the provider's limit. Providers too small for `needChars` are skipped when a
 * larger one is available, so long texts aren't silently cut.
 * Calls onDelta(text) for each piece; returns the full text.
 */
export async function streamCompletion(buildMessages, onDelta, { signal, needChars = 0 } = {}) {
  let list = providers();
  const fits = list.filter((p) => (p.maxChars || DEFAULT_MAX_CHARS) >= needChars);
  if (fits.length) list = fits;
  if (!list.length) {
    throw httpError(500, "No AI provider is configured. Add GROQ_API_KEY, OPENROUTER_API_KEY or ZAI_API_KEY.");
  }

  const errors = [];
  for (const p of list) {
    let res;
    try {
      res = await fetchWithRetry(`${p.baseUrl}/chat/completions`, {
        method: "POST",
        signal,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${p.apiKey}` },
        body: JSON.stringify({
          ...(p.model.includes(",") ? { models: p.model.split(",").map((m) => m.trim()) } : { model: p.model }),
          messages: buildMessages(p.maxChars || DEFAULT_MAX_CHARS),
          stream: true,
          ...p.extra,
        }),
      });
    } catch (err) {
      if (signal?.aborted) throw err;
      errors.push(`${p.name}: ${err.message}`);
      continue;
    }
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      errors.push(`${p.name}: ${data?.error?.message || `status ${res.status}`}`);
      continue;
    }

    // Read the server-sent events stream.
    let full = "";
    let buffer = "";
    const decoder = new TextDecoder();
    for await (const chunk of res.body) {
      buffer += decoder.decode(chunk, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines) {
        const data = line.trim();
        if (!data.startsWith("data:")) continue;
        const payload = data.slice(5).trim();
        if (payload === "[DONE]") continue;
        try {
          const delta = JSON.parse(payload)?.choices?.[0]?.delta?.content;
          if (delta) {
            full += delta;
            onDelta(delta);
          }
        } catch {
          /* ignore keep-alive or partial lines */
        }
      }
    }
    if (full.trim()) return full;
    errors.push(`${p.name}: empty response`);
  }

  const busy = errors.every((e) => /overload|rate|429|busy|limit/i.test(e));
  console.error("[ai] all providers failed:", errors.join(" | "));
  throw httpError(
    busy ? 429 : 502,
    busy
      ? "All free AI services are busy right now. Please try again in a minute."
      : "The AI services couldn't produce an answer right now. Please try again."
  );
}

/** Non-streaming helper: returns the whole answer. */
export const complete = (buildMessages, opts) => streamCompletion(buildMessages, () => {}, opts);

/** Runs fn over items with at most `limit` running at once (keeps order). */
export async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i).then(
        (value) => ({ ok: true, value }),
        (error) => ({ ok: false, error })
      );
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

// Free-tier models are often briefly overloaded (429) or flaky (5xx).
const RETRY_DELAYS_MS = [1000, 2500];

async function fetchWithRetry(url, options) {
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetch(url, options);
    } catch (err) {
      if (options.signal?.aborted || attempt >= RETRY_DELAYS_MS.length) throw err;
    }
    if (res && !(res.status === 429 || res.status >= 500)) return res;
    if (attempt >= RETRY_DELAYS_MS.length) return res;
    const retryAfter = Number(res?.headers.get("retry-after"));
    const wait = retryAfter > 0 && retryAfter <= 5 ? retryAfter * 1000 : RETRY_DELAYS_MS[attempt];
    await new Promise((r) => setTimeout(r, wait));
  }
}
