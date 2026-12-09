// Share links carry the summary itself, compressed into the URL fragment
// (#s=...). Fragments are never sent to the server, so nothing is stored.

async function pipe(bytes, stream) {
  const out = new Blob([bytes]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

function toBase64Url(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const fromBase64Url = (str) =>
  Uint8Array.from(atob(str.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** Item -> compact token. */
export async function encodeShare(item) {
  const payload = {
    t: item.title,
    u: item.url || undefined,
    s: item.site || undefined,
    m: item.summary,
    y: item.style,
    l: item.language,
    k: item.kind,
    o: item.mode || undefined,
    r: item.sources?.map((s) => ({ t: s.title, u: s.url })),
  };
  const bytes = await pipe(new TextEncoder().encode(JSON.stringify(payload)), new CompressionStream("deflate-raw"));
  return toBase64Url(bytes);
}

/** Token -> item, or null if it's not a valid share token. */
export async function decodeShare(token) {
  try {
    const bytes = await pipe(fromBase64Url(token), new DecompressionStream("deflate-raw"));
    const p = JSON.parse(new TextDecoder().decode(bytes));
    if (!p.m) return null;
    return {
      id: "shared",
      shared: true,
      title: p.t || "Shared summary",
      url: p.u,
      site: p.s,
      summary: p.m,
      style: p.y,
      language: p.l || "English",
      kind: p.k || "article",
      mode: p.o,
      sources: p.r?.map((s) => ({ title: s.t, url: s.u })),
    };
  } catch {
    return null;
  }
}

export const makeShareUrl = async (item) => `${location.origin}/#s=${await encodeShare(item)}`;

export async function readShareFromHash() {
  const match = location.hash.match(/^#s=([\w-]+)$/);
  return match ? decodeShare(match[1]) : null;
}
