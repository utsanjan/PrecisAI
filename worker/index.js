// Cloudflare Worker that serves the PrecisAI API (api/*.js) so the API keys
// can live in GitHub secrets: the "Deploy API" GitHub Actions workflow deploys
// this Worker and uploads the secrets to it. The website itself stays on Vercel.
//
// The handlers in api/ are written against a small subset of Node's req/res;
// runNodeHandler() adapts a Worker Request/Response to that subset, including
// streaming.
import extract from "../api/extract.js";
import summarize from "../api/summarize.js";
import chat from "../api/chat.js";
import favicon from "../api/favicon.js";

const ROUTES = { extract, summarize, chat, favicon };
const DEFAULT_ORIGINS = ["https://precisai.vercel.app", "http://localhost:5173"];

export function corsHeaders(request, env = {}) {
  const origin = request.headers.get("Origin");
  const configured = String(env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const allowed = configured.length ? configured : DEFAULT_ORIGINS;
  const ok = origin && (allowed.includes(origin) || origin.startsWith("chrome-extension://"));
  if (!ok) return { Vary: "Origin" };
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Expose-Headers": "X-Cache",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

export default {
  async fetch(request, env = {}, ctx) {
    // The shared handlers read their configuration from process.env.
    for (const [key, value] of Object.entries(env)) {
      if (typeof value === "string") process.env[key] = value;
    }

    const url = new URL(request.url);
    const cors = corsHeaders(request, env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    if (url.pathname === "/") {
      return Response.json({ service: "PrecisAI API", ok: true }, { headers: cors });
    }
    const match = url.pathname.match(/^\/api\/([a-z-]+)$/);
    const handler = match && ROUTES[match[1]];
    if (!handler) return Response.json({ error: "Not found" }, { status: 404, headers: cors });

    let body;
    if (request.method === "POST") {
      try {
        body = await request.json();
      } catch {
        return Response.json({ error: "Invalid JSON body." }, { status: 400, headers: cors });
      }
    }
    return runNodeHandler(handler, request, body, cors, ctx);
  },
};

export function runNodeHandler(handler, request, body, cors, ctx) {
  const url = new URL(request.url);
  const headers = {};
  for (const [k, v] of request.headers) headers[k.toLowerCase()] = v;
  headers["x-forwarded-for"] = request.headers.get("CF-Connecting-IP") || headers["x-forwarded-for"] || "";

  const req = {
    method: request.method,
    url: url.pathname + url.search,
    headers,
    body: body ?? {},
    socket: {},
  };

  return new Promise((resolve) => {
    const { readable, writable } = new TransformStream();
    const writer = writable.getWriter();
    const encoder = new TextEncoder();
    const closeListeners = [];

    const res = {
      statusCode: 200,
      headers: {},
      headersSent: false,
      writableEnded: false,
      setHeader(key, value) {
        this.headers[key] = value;
      },
      on(event, fn) {
        if (event === "close") closeListeners.push(fn);
        return this;
      },
      write(chunk) {
        start();
        writer.write(typeof chunk === "string" ? encoder.encode(chunk) : chunk).catch(clientGone);
        return true;
      },
      end(chunk) {
        if (this.writableEnded) return;
        if (chunk !== undefined && chunk !== "") this.write(chunk);
        else start();
        this.writableEnded = true;
        writer.close().catch(() => {});
      },
    };

    // The response (status + headers) is sent on the first write, like Node.
    function start() {
      if (res.headersSent) return;
      res.headersSent = true;
      resolve(new Response(readable, { status: res.statusCode, headers: { ...res.headers, ...cors } }));
    }
    function clientGone() {
      if (!res.writableEnded) closeListeners.forEach((fn) => fn());
    }
    request.signal?.addEventListener?.("abort", clientGone);

    const done = Promise.resolve()
      .then(() => handler(req, res))
      .catch((err) => {
        console.error("[worker]", err);
        if (!res.headersSent) {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(JSON.stringify({ error: "Something went wrong." }));
        } else {
          res.end();
        }
      })
      .finally(() => {
        if (!res.writableEnded) res.end();
      });
    ctx?.waitUntil?.(done);
  });
}
