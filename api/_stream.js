// Streams generated text to the client as plain text.

/**
 * Calls produce({ signal, write }) and streams whatever it writes.
 * The response starts on the first write, so errors before that still
 * become proper JSON error responses.
 */
export async function respondWithStream(res, produce) {
  const controller = new AbortController();
  res.on("close", () => {
    if (!res.writableEnded) controller.abort(); // client went away
  });

  const start = () => {
    if (res.headersSent) return;
    res.statusCode = 200;
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("X-Accel-Buffering", "no");
  };
  const write = (delta) => {
    start();
    res.write(delta);
  };

  const full = await produce({ signal: controller.signal, write });
  start();
  res.end();
  return full;
}

export function sendCachedText(res, text) {
  res.statusCode = 200;
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("X-Cache", "hit");
  res.end(text);
}
