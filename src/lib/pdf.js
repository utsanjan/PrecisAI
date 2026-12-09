// Reads text out of a PDF in the browser; the file is never uploaded.
const MAX_PAGES = 400;

export async function readPdf(file) {
  const [pdfjs, { default: workerSrc }] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;

  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages = Math.min(doc.numPages, MAX_PAGES);
  const parts = [];
  for (let i = 1; i <= pages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    parts.push(content.items.map((it) => it.str + (it.hasEOL ? "\n" : " ")).join(""));
  }
  const meta = await doc.getMetadata().catch(() => null);
  const text = parts.join("\n\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (text.split(/\s+/).length < 20) {
    throw new Error("This PDF has no selectable text (it may be a scanned image), so it can't be summarized.");
  }
  return {
    title: meta?.info?.Title?.trim() || file.name.replace(/\.pdf$/i, ""),
    text,
    truncated: doc.numPages > MAX_PAGES,
  };
}
