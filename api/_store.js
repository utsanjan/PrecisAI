// Rate limiting and caching.
// With UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN set (Upstash has a
// free plan), limits and cache are shared by every server instance. Without
// them, each instance keeps its own in-memory copy, which still stops bursts.
import { httpError } from "./_http.js";

const redisConfig = () => {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url: url.replace(/\/$/, ""), token } : null;
};

async function redis(commands) {
  const cfg = redisConfig();
  const res = await fetch(`${cfg.url}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
    body: JSON.stringify(commands),
  });
  if (!res.ok) throw new Error(`Upstash error ${res.status}`);
  const out = await res.json();
  return out.map((r) => {
    if (r.error) throw new Error(r.error);
    return r.result;
  });
}

function clientIp(req) {
  const fwd = req.headers["x-forwarded-for"];
  return (Array.isArray(fwd) ? fwd[0] : fwd || "").split(",")[0].trim() || req.socket?.remoteAddress || "unknown";
}

// --- Rate limiting (fixed window per visitor) --------------------------------

const memHits = new Map();

export async function rateLimit(req, bucket, { limit, windowMs }) {
  const window = Math.floor(Date.now() / windowMs);
  const key = `rl:${bucket}:${clientIp(req)}:${window}`;
  let count;

  if (redisConfig()) {
    try {
      [count] = await redis([["INCR", key], ["PEXPIRE", key, windowMs]]);
    } catch (err) {
      console.error("[store] rate limit fallback:", err.message);
    }
  }
  if (count === undefined) {
    count = (memHits.get(key) || 0) + 1;
    memHits.set(key, count);
    if (memHits.size > 5000) memHits.delete(memHits.keys().next().value);
  }

  if (count > limit) {
    const waitMin = Math.max(1, Math.ceil(((window + 1) * windowMs - Date.now()) / 60000));
    throw httpError(429, `You're going a bit fast. Please try again in ${waitMin} minute${waitMin === 1 ? "" : "s"}.`);
  }
}

// --- Cache --------------------------------------------------------------------

const MAX_REDIS_VALUE = 900_000; // stay under Upstash's request size limit

export function createCache(namespace, { max = 200, ttlMs = 24 * 60 * 60 * 1000 } = {}) {
  const mem = new Map();
  return {
    async get(key) {
      if (redisConfig()) {
        try {
          const [raw] = await redis([["GET", `c:${namespace}:${key}`]]);
          if (raw) return JSON.parse(raw);
        } catch (err) {
          console.error("[store] cache read fallback:", err.message);
        }
      }
      const entry = mem.get(key);
      if (!entry || Date.now() - entry.at > ttlMs) return undefined;
      return entry.value;
    },
    async set(key, value) {
      mem.delete(key);
      mem.set(key, { value, at: Date.now() });
      if (mem.size > max) mem.delete(mem.keys().next().value);
      if (redisConfig()) {
        const raw = JSON.stringify(value);
        if (raw.length > MAX_REDIS_VALUE) return;
        await redis([["SET", `c:${namespace}:${key}`, raw, "PX", ttlMs]]).catch((err) =>
          console.error("[store] cache write failed:", err.message)
        );
      }
    },
  };
}
