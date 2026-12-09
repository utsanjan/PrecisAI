// Small HTTP helpers shared by the API routes. They use only plain Node
// request/response APIs, so the same handlers run on Vercel, inside the
// Vite dev server and in tests. Files starting with "_" are not routes.
import { createHash } from "node:crypto";

export async function readJson(req) {
  if (req.body && typeof req.body === "object") return req.body; // Vercel pre-parses JSON
  if (typeof req.body === "string") return JSON.parse(req.body || "{}");
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 4_000_000) throw httpError(413, "Request is too large.");
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    throw httpError(400, "Invalid JSON body.");
  }
}

export function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(body));
}

export function sendError(res, err) {
  if (res.headersSent) return res.end();
  sendJson(res, err.status || 500, { error: err.message || "Something went wrong.", ...(err.code && { code: err.code }) });
}

export function httpError(status, message, extra = {}) {
  return Object.assign(new Error(message), { status }, extra);
}

export function requirePost(req) {
  if (req.method !== "POST") throw httpError(405, "Use POST.");
}

export function hash(...parts) {
  return createHash("sha256").update(parts.join("\u0000")).digest("hex");
}

export const queryParam = (req, name) => new URL(req.url, "http://localhost").searchParams.get(name);
