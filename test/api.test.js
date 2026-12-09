// API handlers called with fake requests: validation and error handling only
// (nothing here calls the real AI services).
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { EventEmitter } from "node:events";

for (const k of ["GROQ_API_KEY", "OPENROUTER_API_KEY", "ZAI_API_KEY", "SUPADATA_API_KEY", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"]) {
  delete process.env[k];
}

const { default: extract } = await import("../api/extract.js");
const { default: summarize } = await import("../api/summarize.js");
const { default: chat } = await import("../api/chat.js");
const { default: favicon } = await import("../api/favicon.js");
const { rateLimit } = await import("../api/_store.js");

let ipCounter = 0;
let ip;
beforeEach(() => {
  ip = `10.0.0.${++ipCounter}`;
});

function fakeReq({ method = "POST", url = "/", body } = {}) {
  const req = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]);
  Object.assign(req, { method, url, headers: { "x-forwarded-for": ip }, socket: {} });
  return req;
}

function fakeRes() {
  const res = new EventEmitter();
  Object.assign(res, {
    statusCode: 200,
    headers: {},
    body: "",
    headersSent: false,
    writableEnded: false,
    setHeader(k, v) {
      this.headers[k.toLowerCase()] = v;
    },
    write(chunk) {
      this.headersSent = true;
      this.body += chunk;
    },
    end(chunk = "") {
      this.body += chunk;
      this.writableEnded = true;
    },
  });
  return res;
}

async function call(handler, reqOpts) {
  const res = fakeRes();
  await handler(fakeReq(reqOpts), res);
  let json = null;
  try {
    json = JSON.parse(res.body);
  } catch {
    /* not JSON */
  }
  return { status: res.statusCode, json, res };
}

test("extract rejects GET and bad URLs", async () => {
  assert.equal((await call(extract, { method: "GET" })).status, 405);
  const bad = await call(extract, { body: { url: "not a url" } });
  assert.equal(bad.status, 400);
  assert.match(bad.json.error, /valid URL/);
  assert.equal((await call(extract, { body: { url: "ftp://example.com/file" } })).status, 400);
});

test("extract explains YouTube needs a transcript key", async () => {
  const r = await call(extract, { body: { url: "https://www.youtube.com/watch?v=abc" } });
  assert.equal(r.status, 422);
  assert.equal(r.json.code, "youtube");
  assert.match(r.json.error, /Show transcript/);
});

test("summarize validates input before calling any AI", async () => {
  const short = await call(summarize, { body: { text: "too short" } });
  assert.equal(short.status, 400);
  const oneSource = await call(summarize, { body: { sources: [{ text: "x" }], mode: "compare" } });
  assert.equal(oneSource.status, 400);
  assert.match(oneSource.json.error, /two sources/);
});

test("summarize reports missing AI keys clearly", async () => {
  const text = "This is a perfectly reasonable paragraph of text that is long enough to be summarized by the app. ".repeat(3);
  const r = await call(summarize, { body: { text } });
  assert.equal(r.status, 500);
  assert.match(r.json.error, /No AI provider is configured/);
});

test("chat requires content and a question", async () => {
  assert.equal((await call(chat, { body: { messages: [{ role: "user", content: "hi" }] } })).status, 400);
  const noQ = await call(chat, { body: { text: "some text", messages: [] } });
  assert.equal(noQ.status, 400);
  assert.match(noQ.json.error, /Ask a question/);
});

test("favicon rejects invalid domains", async () => {
  for (const domain of ["", "localhost", "a b.com", "../etc/passwd", "x".repeat(300) + ".com"]) {
    const r = await call(favicon, { method: "GET", url: `/api/favicon?domain=${encodeURIComponent(domain)}` });
    assert.equal(r.status, 400, domain);
  }
});

test("rate limit allows up to the limit, then refuses", async () => {
  const req = fakeReq();
  for (let i = 0; i < 3; i++) await rateLimit(req, "test", { limit: 3, windowMs: 60_000 });
  await assert.rejects(rateLimit(req, "test", { limit: 3, windowMs: 60_000 }), (err) => err.status === 429);
});
