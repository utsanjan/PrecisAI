// Prompt building for summaries, long-document notes, multi-source and Q&A.

export const STYLES = {
  tldr: "Write a TL;DR: the core point of the content as a short paragraph of plain prose. Do not use bullet points, numbered lists or headings.",
  bullets: "Write a bullet-point summary. Every line is a bullet starting with '- '. Each bullet is one concise, self-contained point.",
  takeaways:
    "Structure the answer as three sections: '## Key takeaways' (a numbered list of the most important, practical insights), " +
    "'## Main claims' (bullets with the central claims the content makes, attributed neutrally, e.g. 'The author argues…'), " +
    "and '## Notable quotes' (up to 3 short quotes copied word for word from the text, in quotation marks; omit this section if there are none).",
  detailed: "Write a thorough summary organised under short '## ' section headings, with a few sentences per section.",
};

export const LENGTHS = {
  short: { tldr: "1–2 sentences.", bullets: "3–4 bullets.", takeaways: "3 takeaways, 2–3 claims.", detailed: "2–3 short sections." },
  medium: { tldr: "2–3 sentences.", bullets: "5–7 bullets.", takeaways: "5 takeaways, 3–4 claims.", detailed: "3–5 sections." },
  long: { tldr: "4–5 sentences.", bullets: "8–12 bullets.", takeaways: "7 takeaways, 5 claims.", detailed: "5–7 sections with more detail." },
};

export const LANGUAGES = [
  "English", "Hindi", "Bengali", "Spanish", "French", "German", "Portuguese", "Italian",
  "Chinese (Simplified)", "Japanese", "Korean", "Arabic", "Russian", "Indonesian", "Turkish",
];

const FORMAT_RULES =
  "Use simple Markdown only: '## ' headings, '- ' bullets, '1. ' numbered lists and **bold**. " +
  "No tables, links, code blocks or emojis. Never invent facts that are not in the content.";

const CITE_RULES =
  "The content is split into numbered passages like [12]. End every bullet, list item or sentence with the number(s) " +
  "of the passage(s) it is based on, in square brackets, e.g. [3] or [3, 7]. Cite at most 3 passages per point, choosing the most relevant. " +
  "Use only numbers that appear in the content. " +
  "Do not cite in headings.";

export function normalizeOptions({ style, length, language } = {}) {
  return {
    style: STYLES[style] ? style : "bullets",
    length: LENGTHS[length] ? length : "medium",
    language: LANGUAGES.includes(language) ? language : "English",
  };
}

const titled = (title, body) => `${title ? `Title: ${title}\n\n` : ""}${body}`;

/** Final summary. `passages` is numbered text, or numbered notes from earlier sections. */
export function summaryMessages({ title, passages, style, length, language, fromNotes }, maxChars) {
  return [
    {
      role: "system",
      content:
        "You are PrecisAI, an expert at summarising articles, documents and transcripts accurately. " +
        (fromNotes
          ? "The content is a long document that was condensed section by section into notes; summarise the whole document from these notes. The notes already carry passage numbers in square brackets: keep them on the points you use. "
          : CITE_RULES + " ") +
        `${STYLES[style]} Length: ${LENGTHS[length][style]} ` +
        `Write the entire answer in ${language}, even if the content is in another language. ${FORMAT_RULES}`,
    },
    { role: "user", content: titled(title, passages).slice(0, maxChars) },
  ];
}

/** Notes for one section of a long document (in English; the final pass translates). */
export function notesMessages({ title, passages, part, total }, maxChars) {
  return [
    {
      role: "system",
      content:
        `You are condensing part ${part} of ${total} of a long document so it can be summarised later. ` +
        "Write 6–12 dense bullets ('- ') capturing the key facts, arguments, numbers, names and conclusions in this part. " +
        CITE_RULES +
        " No introduction or conclusion, only the bullets.",
    },
    { role: "user", content: titled(title, passages).slice(0, maxChars) },
  ];
}

/** Combine or compare several sources, cited as [S1], [S2]… */
export function multiMessages({ sources, mode, style, length, language }, maxChars) {
  const per = Math.floor(maxChars / sources.length) - 200;
  const body = sources
    .map((s, i) => `=== Source S${i + 1}: ${s.title || s.url || "Untitled"} ===\n${s.body.slice(0, per)}`)
    .join("\n\n");
  const task =
    mode === "compare"
      ? "Compare the sources. Structure the answer as '## Where they agree', '## Where they differ' (contrast what each source says), " +
        "and '## Bottom line' (2–3 sentences on what a reader should take away). "
      : `Combine the sources into one summary of the topic as a whole, merging overlapping points. ${STYLES[style]} Length: ${LENGTHS[length][style]} `;
  return [
    {
      role: "system",
      content:
        `You are PrecisAI. You are given ${sources.length} sources labelled S1, S2… ${task}` +
        "After every point, cite the source(s) it comes from as [S1], [S2] or [S1, S2]. " +
        `Write the entire answer in ${language}. ${FORMAT_RULES}`,
    },
    { role: "user", content: body },
  ];
}

export function chatMessages({ title, summary, passages, messages, language }, maxChars) {
  return [
    {
      role: "system",
      content:
        "You are PrecisAI. Answer the user's questions about the content below, using only that content. " +
        "If the answer isn't in it, say so plainly. Be concise. " +
        `${CITE_RULES} Answer in ${language} unless the user writes in another language. ${FORMAT_RULES}\n\n` +
        (summary ? `--- SUMMARY (for orientation) ---\n${summary.slice(0, 3000)}\n\n` : "") +
        `--- CONTENT ---\n${titled(title, passages).slice(0, maxChars)}`,
    },
    ...messages,
  ];
}
