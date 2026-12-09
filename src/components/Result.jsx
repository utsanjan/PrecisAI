import { useEffect, useState } from "react";
import Markdown from "./Markdown";
import { useCitations } from "./Citations";
import { stripMarkdown } from "../lib/markdown";
import { makeShareUrl } from "../lib/share";
import { useToast } from "../lib/toast";
import { faviconUrl, hostOf } from "../lib/history";
import { countWords, readMinutes, speechLang, styleLabel } from "../lib/options";
import {
  CheckIcon, ClockIcon, CopyIcon, DownloadIcon, PrintIcon, RefreshIcon, ShareIcon,
  SpeakerIcon, StopIcon, VideoIcon, FileIcon, TextIcon, LayersIcon,
} from "./Icons";

const KIND = {
  article: { heading: "Article", Icon: null },
  video: { heading: "Video", label: "Video", Icon: VideoIcon },
  pdf: { heading: "PDF", label: "PDF", Icon: FileIcon },
  text: { heading: "Text", label: "Text", Icon: TextIcon },
  multi: { heading: "Combined", label: "Sources", Icon: LayersIcon },
};

const headingFor = (item) => {
  if (item.shared) return "Shared";
  if (item.kind === "multi") return item.mode === "compare" ? "Source" : "Combined";
  return KIND[item.kind]?.heading || "Article";
};
const secondWord = (item) => (item.kind === "multi" && item.mode === "compare" ? "Comparison" : "Summary");

function formatDate(value) {
  const d = new Date(value);
  return isNaN(d) ? null : d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

const ActionButton = ({ onClick, label, children, active }) => (
  <button type="button" onClick={onClick} title={label} aria-label={label} className={active ? "action_btn action_btn_active" : "action_btn"}>
    {children}
  </button>
);

const Result = ({ item, streaming, onResummarize, canResummarize, onRetry }) => {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const { renderCite, panel, closePanel } = useCitations(item);

  // Stop reading aloud and close the passage panel when the item changes.
  useEffect(() => {
    setSpeaking(false);
    closePanel();
    return () => window.speechSynthesis?.cancel();
  }, [item.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const sourceWords = item.words || 0;
  const summaryWords = countWords(item.summary);
  const saved = sourceWords ? readMinutes(sourceWords) - readMinutes(summaryWords) : 0;
  const published = item.publishedTime && formatDate(item.publishedTime);
  const kind = KIND[item.kind];
  const icon = item.url && item.kind !== "video" ? faviconUrl(item.url) : null;

  const markdownDoc = () => {
    const sources = item.sources?.length
      ? `Sources:\n${item.sources.map((s, i) => `- S${i + 1}: ${s.title}${s.url ? ` (${s.url})` : ""}`).join("\n")}\n\n`
      : item.url
        ? `Source: ${item.url}\n\n`
        : "";
    return `# ${item.title}\n\n${sources}*${item.mode === "compare" ? "Comparison" : `${styleLabel(item.style)} summary`} by PrecisAI*\n\n${item.summary}\n`;
  };

  const copySummary = async () => {
    await navigator.clipboard.writeText(stripMarkdown(item.summary));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast("Summary copied");
  };

  const download = () => {
    const blob = new Blob([markdownDoc()], { type: "text/markdown" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${(item.title || "summary").replace(/[^\w\- ]+/g, "").trim().slice(0, 60) || "summary"}.md`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast("Downloaded as Markdown");
  };

  const share = async () => {
    const url = await makeShareUrl(item);
    if (navigator.share && /Mobi|Android/i.test(navigator.userAgent)) {
      try {
        await navigator.share({ title: item.title, url });
        return;
      } catch {
        /* cancelled: fall back to copying */
      }
    }
    await navigator.clipboard.writeText(url);
    toast("Share link copied. Anyone with it can read this summary.");
  };

  const toggleSpeech = () => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    if (speaking) {
      synth.cancel();
      setSpeaking(false);
      return;
    }
    const utter = new SpeechSynthesisUtterance(stripMarkdown(item.summary).replace(/•/g, ""));
    utter.lang = speechLang(item.language);
    utter.rate = 1.02;
    utter.onend = utter.onerror = () => setSpeaking(false);
    synth.cancel();
    synth.speak(utter);
    setSpeaking(true);
  };

  return (
    <article className="flex flex-col gap-3 w-full text-left print_area" aria-busy={streaming}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h2 className="font-satoshi font-bold text-gray-300 text-xl">
          {headingFor(item)} <span className="blue_gradient">{secondWord(item)}</span>
        </h2>
        {!streaming && (
          <div className="flex gap-1.5 no_print" role="toolbar" aria-label="Summary actions">
            <ActionButton onClick={copySummary} label="Copy summary" active={copied}>
              {copied ? <CheckIcon /> : <CopyIcon />}
            </ActionButton>
            <ActionButton onClick={download} label="Download as Markdown">
              <DownloadIcon />
            </ActionButton>
            <ActionButton onClick={() => window.print()} label="Save as PDF or print">
              <PrintIcon />
            </ActionButton>
            <ActionButton onClick={share} label="Copy share link">
              <ShareIcon />
            </ActionButton>
            {"speechSynthesis" in window && (
              <ActionButton onClick={toggleSpeech} label={speaking ? "Stop reading" : "Listen"} active={speaking}>
                {speaking ? <StopIcon /> : <SpeakerIcon />}
              </ActionButton>
            )}
          </div>
        )}
      </div>

      <div className="summary_box">
        {/* Source details */}
        <div className="flex flex-col gap-1 pb-3 mb-3 border-b border-gray-300/70">
          <div className="flex items-center gap-2 min-w-0">
            {icon ? (
              <img src={icon} alt="" className="w-4 h-4 rounded-sm shrink-0" />
            ) : (
              kind?.Icon && <kind.Icon className={`w-4 h-4 shrink-0 ${item.kind === "video" ? "text-red-600" : "text-gray-600"}`} />
            )}
            {item.url ? (
              <a href={item.url} target="_blank" rel="noreferrer" className="font-satoshi font-bold text-gray-800 hover:underline truncate">
                {item.title}
              </a>
            ) : (
              <span className="font-satoshi font-bold text-gray-800 truncate">{item.title}</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-600 font-inter">
            {item.site && <span>{item.site}</span>}
            {kind?.label && !item.site && <span>{kind.label}</span>}
            {published && <span>Published {published}</span>}
            {sourceWords > 0 && (
              <span className="flex items-center gap-1">
                <ClockIcon className="w-3 h-3" /> {readMinutes(sourceWords)} min {item.kind === "video" ? "transcript" : "read"}
              </span>
            )}
            {!streaming && saved > 0 && <span className="text-green-700 font-semibold">~{saved} min saved</span>}
            {item.kind !== "multi" && item.style && <span className="badge">{styleLabel(item.style)}</span>}
            {item.language && item.language !== "English" && <span className="badge">{item.language}</span>}
            {item.sections > 1 && <span className="badge">Long document · {item.sections} sections</span>}
          </div>
          {item.sources?.length > 0 && (
            <ol className="mt-1 flex flex-col gap-0.5 text-xs">
              {item.sources.map((s, i) => (
                <li key={i} className="flex items-center gap-1.5 min-w-0">
                  <span className="badge shrink-0">S{i + 1}</span>
                  {s.url && <img src={faviconUrl(s.url)} alt="" className="w-3.5 h-3.5 shrink-0" />}
                  {s.url ? (
                    <a href={s.url} target="_blank" rel="noreferrer" className="text-gray-700 hover:underline truncate">
                      {s.title || hostOf(s.url)}
                    </a>
                  ) : (
                    <span className="text-gray-700 truncate">{s.title}</span>
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="font-inter font-medium text-sm text-gray-700">
          <Markdown text={item.summary} renderCite={streaming ? undefined : renderCite} />
          {streaming && <span className="cursor_blink" aria-hidden="true" />}
        </div>
        {panel}
      </div>

      {item.incomplete && !streaming && (
        <p className="text-sm text-orange-300 font-satoshi no_print">
          This summary was stopped before it finished.{" "}
          <button type="button" onClick={onRetry} className="underline font-semibold hover:text-orange-200">
            Try again
          </button>
        </p>
      )}

      {!streaming && canResummarize && (
        <button type="button" onClick={onResummarize} className="self-end flex items-center gap-1.5 text-xs text-gray-300 hover:text-white font-satoshi no_print">
          <RefreshIcon className="w-3.5 h-3.5" /> Re-summarize with current options
        </button>
      )}
    </article>
  );
};

export default Result;
