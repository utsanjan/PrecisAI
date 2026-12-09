// POST /api/chat  { text, title?, summary?, language?, messages: [{ role, content }] }  ->  streamed answer
// Long texts: only the passages most related to the question are sent.
import { readJson, sendError, httpError, requirePost } from "./_http.js";
import { rateLimit } from "./_store.js";
import { streamCompletion } from "./_ai.js";
import { normalizeOptions, chatMessages } from "./_prompts.js";
import { respondWithStream } from "./_stream.js";
import { MAX_TEXT_CHARS, segmentText, numbered, selectRelevant } from "../shared/text.js";

// Up to this size the whole text is sent; beyond it, only the most relevant passages.
const FULL_TEXT_CHARS = 60_000;

export default async function handler(req, res) {
  try {
    requirePost(req);
    const body = await readJson(req);
    const text = String(body.text || "").trim().slice(0, MAX_TEXT_CHARS);
    if (!text) throw httpError(400, "The original content is missing, so questions can't be answered.");

    const messages = (Array.isArray(body.messages) ? body.messages : [])
      .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      .slice(-12)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
    if (!messages.length || messages.at(-1).role !== "user") throw httpError(400, "Ask a question first.");

    await rateLimit(req, "ai", { limit: 30, windowMs: 10 * 60 * 1000 });

    const segs = segmentText(text);
    let passages = numbered(segs);
    if (passages.length > FULL_TEXT_CHARS) {
      const recentQuestions = messages.filter((m) => m.role === "user").slice(-2).map((m) => m.content).join(" ");
      passages = selectRelevant(segs, recentQuestions, FULL_TEXT_CHARS);
    }

    const { language } = normalizeOptions(body);
    const args = {
      title: String(body.title || "").slice(0, 300),
      summary: String(body.summary || ""),
      passages,
      messages,
      language,
    };
    await respondWithStream(res, ({ signal, write }) =>
      streamCompletion((max) => chatMessages(args, max), write, { signal, needChars: passages.length + 5000 })
    );
  } catch (err) {
    if (err.name === "AbortError") return res.end();
    sendError(res, err);
  }
}
