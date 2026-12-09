// The Cloudflare Worker entry: CORS, routing and the Node req/res adapter.
import { test } from "node:test";
import assert from "node:assert/strict";

for (const k of ["GROQ_API_KEY", "OPENROUTER_API_KEY", "ZAI_API_KEY", "SUPADATA_API_KEY", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"]) {
  delete process.env[k];
}
const { default: worker, runNodeHandler } = await import("../worker/index.js");

const BASE = "https://precisai-api.example.workers.dev";
const SITE = "https://precisai.vercel.app";
const env = { ALLOWED_ORIGINS: `${SITE},http://localhost:5173` };
const post = (path, body, origin = SITE) =>
  new Request(BASE + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin, "CF-Connecting-IP": `203.0.113.${Math.floor(Math.random() * 250)}` },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

test("preflight from the website is allowed", async () => {
  const res = await worker.fetch(new Request(BASE + "/api/summarize", { method: "OPTIONS", headers: { Origin: SITE } }), env);
  assert.equal(res.status, 204);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), SITE);
  assert.match(res.headers.get("Access-Control-Allow-Methods"), /POST/);
});

test("other websites get no CORS permission", async () => {
  const res = await worker.fetch(new Request(BASE + "/api/summarize", { method: "OPTIONS", headers: { Origin: "https://evil.example" } }), env);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), null);
});

test("health check and unknown routes", async () => {
  assert.equal((await (await worker.fetch(new Request(BASE + "/"), env)).json()).ok, true);
  const res = await worker.fetch(new Request(BASE + "/api/nope", { headers: { Origin: SITE } }), env);
  assert.equal(res.status, 404);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), SITE);
});

test("invalid JSON is a 400", async () => {
  const res = await worker.fetch(post("/api/summarize", "{not json"), env);
  assert.equal(res.status, 400);
});

test("handler errors pass through with CORS headers", async () => {
  const res = await worker.fetch(post("/api/extract", { url: "not a url" }), env);
  assert.equal(res.status, 400);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), SITE);
  assert.match((await res.json()).error, /valid URL/);
});

test("missing AI keys are reported clearly", async () => {
  const text = "This is a perfectly reasonable paragraph of text that is long enough to be summarized. ".repeat(4);
  const res = await worker.fetch(post("/api/summarize", { text }), env);
  assert.equal(res.status, 500);
  assert.match((await res.json()).error, /No AI provider is configured/);
});

test("worker env values reach the handlers via process.env", async () => {
  const res = await worker.fetch(post("/api/extract", { url: "https://www.youtube.com/watch?v=x" }), { ...env, SUPADATA_API_KEY: "" });
  assert.equal((await res.json()).code, "youtube");
});

test("adapter streams writes and keeps status and headers", async () => {
  const handler = async (req, res) => {
    assert.equal(req.method, "POST");
    assert.deepEqual(req.body, { a: 1 });
    assert.equal(req.headers["x-forwarded-for"], "198.51.100.7");
    res.statusCode = 201;
    res.setHeader("Content-Type", "text/plain");
    res.write("Hello ");
    await new Promise((r) => setTimeout(r, 10));
    res.write("streaming ");
    res.end("world");
  };
  const request = new Request(BASE + "/x", { method: "POST", headers: { "CF-Connecting-IP": "198.51.100.7" } });
  const res = await runNodeHandler(handler, request, { a: 1 }, { "X-Test": "1" });
  assert.equal(res.status, 201);
  assert.equal(res.headers.get("X-Test"), "1");
  assert.equal(await res.text(), "Hello streaming world");
});

test("adapter turns a crash into a 500", async () => {
  const res = await runNodeHandler(() => {
    throw new Error("boom");
  }, new Request(BASE + "/x"), undefined, {});
  assert.equal(res.status, 500);
});
