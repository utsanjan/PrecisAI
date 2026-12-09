// GET /api/favicon?domain=example.com  ->  the site's icon
// Proxied so visitors' browsers don't contact a third-party icon service:
// the icon service only sees this server, never the visitor.
import { queryParam } from "./_http.js";

const DOMAIN_RE = /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

// 1x1 transparent GIF for sites without an icon.
const EMPTY = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

export default async function handler(req, res) {
  const domain = String(queryParam(req, "domain") || "").toLowerCase();
  if (!DOMAIN_RE.test(domain)) {
    res.statusCode = 400;
    return res.end("Invalid domain");
  }

  let body = EMPTY;
  let type = "image/gif";
  try {
    const upstream = await fetch(`https://icons.duckduckgo.com/ip3/${domain}.ico`, { signal: AbortSignal.timeout(5000) });
    const ct = upstream.headers.get("content-type") || "";
    if (upstream.ok && ct.startsWith("image/")) {
      const buf = Buffer.from(await upstream.arrayBuffer());
      if (buf.length > 0 && buf.length < 200_000) {
        body = buf;
        type = ct;
      }
    }
  } catch {
    /* fall through to the empty image */
  }

  res.statusCode = 200;
  res.setHeader("Content-Type", type);
  // Browsers keep it a day; Vercel's CDN keeps it a week.
  res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400");
  res.end(body);
}
