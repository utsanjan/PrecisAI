import "./App.css";
import "./App.scss";

import { useCallback, useEffect, useRef, useState } from "react";
import { Hero, Composer, Result, Chat, History, Footer, PrivacyDialog, ToastProvider } from "./components";
import { SparkIcon } from "./components/Icons";
import { loader } from "./assets";
import { extractUrl, streamPost } from "./lib/api";
import { loadHistory, saveHistory } from "./lib/history";
import { loadOptions, saveOptions, countWords } from "./lib/options";
import { readPdf } from "./lib/pdf";
import { readShareFromHash } from "./lib/share";
import { useToast } from "./lib/toast";
import { sectionsFor } from "../shared/text.js";

const URL_RE = /https?:\/\/[^\s]+/i;

const EXAMPLES = [
  { label: "Essay", title: "How to Do Great Work", url: "https://paulgraham.com/greatwork.html" },
  { label: "Wikipedia", title: "Large language model", url: "https://en.wikipedia.org/wiki/Large_language_model" },
  { label: "Research PDF", title: "Attention Is All You Need", url: "https://arxiv.org/pdf/1706.03762" },
];

// Links shared into the installed app or sent by the browser extension
// arrive as ?url=, ?text= or ?title= query parameters.
function readIncoming() {
  const params = new URLSearchParams(location.search);
  const url = params.get("url") || params.get("text")?.match(URL_RE)?.[0];
  const text = params.get("text");
  if (url) return { tab: "url", url };
  if (text && countWords(text) >= 20) return { tab: "text", text, title: params.get("title") || "" };
  return null;
}

const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const shorten = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

function stageLabel(stage) {
  if (!stage) return "";
  if (stage.name === "reading") return stage.count > 1 ? `Reading ${stage.count} sources…` : "Reading the content…";
  if (stage.name === "pdf") return "Reading your PDF…";
  if (stage.sections > 1) return `Long document: condensing ${stage.sections} sections, then summarizing. This can take a minute…`;
  return "Writing your summary…";
}

const Workspace = () => {
  const toast = useToast();
  const [options, setOptions] = useState(loadOptions);
  const [history, setHistory] = useState(loadHistory);
  const [current, setCurrent] = useState(null);
  const [stage, setStage] = useState(null); // { name: reading | pdf | summarizing, count?, sections? }
  const [error, setError] = useState(null);
  const [announcement, setAnnouncement] = useState("");
  const [incoming] = useState(readIncoming);
  const abortRef = useRef(null);
  const lastSourceRef = useRef(null);
  const privacyRef = useRef(null);
  const resultsRef = useRef(null);

  useEffect(() => saveOptions(options), [options]);
  useEffect(() => saveHistory(history), [history]);

  const upsert = useCallback((item) => {
    setHistory((h) => [item, ...h.filter((x) => x.id !== item.id)]);
  }, []);

  const summarize = useCallback(
    async (source, opts = options) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      lastSourceRef.current = source;
      setError(null);
      setCurrent(null);
      setAnnouncement("");
      resultsRef.current?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "nearest" });

      try {
        // 1. Get the text.
        let base;
        let request;
        if (source.type === "url") {
          setStage({ name: "reading" });
          base = await extractUrl(source.url, controller.signal);
        } else if (source.type === "pdf") {
          setStage({ name: "pdf" });
          const pdf = await readPdf(source.file);
          base = { kind: "pdf", title: pdf.title, site: "PDF document", text: pdf.text, words: countWords(pdf.text) };
        } else if (source.type === "multi") {
          setStage({ name: "reading", count: source.urls.length });
          const results = await Promise.allSettled(source.urls.map((u) => extractUrl(u, controller.signal)));
          const failed = results.findIndex((r) => r.status === "rejected");
          if (failed >= 0) throw new Error(`Source S${failed + 1}: ${results[failed].reason.message}`);
          const srcs = results.map((r) => r.value);
          base = {
            kind: "multi",
            mode: source.mode,
            title:
              source.mode === "compare"
                ? srcs.map((s) => shorten(s.title, 40)).join(" vs ")
                : `${shorten(srcs[0].title, 50)} + ${srcs.length - 1} more`,
            sources: srcs.map(({ title, url, site }) => ({ title, url, site })),
            text: srcs.map((s, i) => `Source S${i + 1}: ${s.title}\n\n${s.text}`).join("\n\n"),
            words: srcs.reduce((n, s) => n + (s.words || 0), 0),
          };
          request = { sources: srcs.map(({ title, url, text }) => ({ title, url, text })), mode: source.mode };
        } else if (source.type === "existing") {
          base = source.item;
        } else {
          const text = source.text.trim();
          const firstLine = text.split("\n")[0];
          base = { kind: "text", title: source.title || shorten(firstLine, 80), site: "Pasted text", text, words: countWords(text) };
        }
        request ??= { text: base.text, title: base.title };

        // 2. Stream the summary.
        const sections = base.kind === "multi" ? 1 : sectionsFor(base.text);
        setStage({ name: "summarizing", sections });
        const item = {
          kind: base.kind,
          mode: base.mode,
          title: base.title,
          url: base.url,
          site: base.site,
          sources: base.sources,
          publishedTime: base.publishedTime,
          text: base.text,
          words: base.words,
          sections,
          id: `${Date.now()}`,
          createdAt: Date.now(),
          summary: "",
          chat: [],
          ...opts,
        };
        setCurrent(item);
        const summary = await streamPost(
          "/api/summarize",
          { ...request, ...opts },
          (t) => setCurrent((c) => (c?.id === item.id ? { ...c, summary: t } : c)),
          controller.signal
        );
        const done = { ...item, summary };
        setCurrent(done);
        upsert(done);
        setAnnouncement(`${done.mode === "compare" ? "Comparison" : "Summary"} ready.`);
      } catch (err) {
        if (err.name === "AbortError") {
          setCurrent((c) => (c?.summary ? { ...c, incomplete: true } : null));
        } else {
          setCurrent(null);
          setError({ message: err.message, code: err.code });
          setAnnouncement(`Error: ${err.message}`);
        }
      } finally {
        if (abortRef.current === controller) setStage(null);
      }
    },
    [options, upsert]
  );

  const retry = () => lastSourceRef.current && summarize(lastSourceRef.current);

  const resummarize = (item) =>
    item.kind === "multi"
      ? summarize({ type: "multi", urls: item.sources.map((s) => s.url), mode: item.mode })
      : summarize({ type: "existing", item });

  // Shared summary links (#s=...) and incoming shares (?url=...) on first load.
  useEffect(() => {
    readShareFromHash().then((shared) => shared && setCurrent(shared));
    if (incoming) {
      window.history.replaceState(null, "", location.pathname + location.hash);
      if (incoming.tab === "url") summarize({ type: "url", url: incoming.url });
      else summarize({ type: "text", text: incoming.text, title: incoming.title });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const openItem = (item) => {
    abortRef.current?.abort();
    setStage(null);
    setError(null);
    setCurrent(item);
    if (location.hash) window.history.replaceState(null, "", location.pathname);
    resultsRef.current?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
  };

  const deleteItem = (id) => {
    const index = history.findIndex((x) => x.id === id);
    const removed = history[index];
    if (!removed) return;
    setHistory((h) => h.filter((x) => x.id !== id));
    if (current?.id === id) setCurrent(null);
    toast(`Deleted “${shorten(removed.title, 40)}”`, {
      action: {
        label: "Undo",
        onClick: () => setHistory((h) => (h.some((x) => x.id === id) ? h : [...h.slice(0, index), removed, ...h.slice(index)])),
      },
    });
  };

  const clearHistory = () => {
    const previous = history;
    setHistory([]);
    setCurrent((c) => (c && previous.some((x) => x.id === c.id) ? null : c));
    toast("History cleared", { action: { label: "Undo", onClick: () => setHistory(previous) } });
  };

  const updateItem = (item) => {
    setCurrent((c) => (c?.id === item.id ? item : c));
    upsert(item);
  };

  const stop = () => abortRef.current?.abort();
  const busy = Boolean(stage);
  const streaming = stage?.name === "summarizing";
  const idle = !busy && !current && !error;

  return (
    <main>
      <div className="main">
        <div className="gradient" />
      </div>
      <div className="app">
        <Hero />

        <section className="mt-12 w-full max-w-2xl flex flex-col gap-8 pb-16">
          <Composer
            options={options}
            onOptionsChange={setOptions}
            onSubmit={summarize}
            onStop={stop}
            busy={busy}
            prefill={incoming}
            onShowPrivacy={() => privacyRef.current?.showModal()}
          />

          <div ref={resultsRef} className="flex flex-col gap-8 items-center scroll-mt-6">
            {idle && (
              <div className="flex flex-col items-center gap-2 no_print">
                <p className="flex items-center gap-1.5 text-xs uppercase tracking-wide font-bold text-gray-400 font-satoshi">
                  <SparkIcon className="w-3.5 h-3.5" /> Try an example
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {EXAMPLES.map((ex) => (
                    <button key={ex.url} type="button" className="example_btn" onClick={() => summarize({ type: "url", url: ex.url })}>
                      <span className="example_label">{ex.label} ·</span> {ex.title}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {busy && !current?.summary && (
              <div className="flex flex-col items-center gap-2 no_print" role="status">
                <img src={loader} alt="" className="w-20 h-20 object-contain" />
                <p className="font-satoshi text-gray-300 text-sm text-center max-w-sm">{stageLabel(stage)}</p>
              </div>
            )}

            {error && !busy && (
              <div className="flex flex-col items-center gap-3 text-center" role="alert">
                <p className="font-inter font-bold text-gray-200">
                  Well, that wasn&apos;t supposed to happen...
                  <br />
                  <span className="font-satoshi font-normal text-gray-300">{error.message}</span>
                </p>
                {lastSourceRef.current && error.code !== "youtube" && (
                  <button type="button" onClick={retry} className="example_btn">
                    Try again
                  </button>
                )}
              </div>
            )}

            {current?.summary && (
              <Result
                item={current}
                streaming={streaming}
                canResummarize={Boolean(current.text || current.sources?.length) && !current.shared}
                onResummarize={() => resummarize(current)}
                onRetry={retry}
              />
            )}

            {current?.text && current.summary && !streaming && !current.incomplete && (
              <Chat item={current} language={options.language} onUpdate={updateItem} />
            )}

            {current?.shared && (
              <p className="text-xs text-gray-400 font-satoshi no_print">
                This summary was shared with you. Summarize something above to make your own.
              </p>
            )}
          </div>

          <History items={history} activeId={current?.id} onOpen={openItem} onDelete={deleteItem} onClear={clearHistory} />
        </section>

        <Footer onShowPrivacy={() => privacyRef.current?.showModal()} />
        <PrivacyDialog dialogRef={privacyRef} />
        <div className="sr-only" aria-live="polite">
          {announcement}
        </div>
      </div>
    </main>
  );
};

const App = () => (
  <ToastProvider>
    <Workspace />
  </ToastProvider>
);

export default App;
