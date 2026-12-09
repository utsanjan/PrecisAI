import { useRef, useState } from "react";
import { STYLES, LENGTHS, LANGUAGES } from "../lib/options";
import { LinkIcon, TextIcon, FileIcon, VideoIcon, StopIcon, XIcon, LayersIcon, PlusIcon } from "./Icons";

const TABS = [
  { id: "url", label: "Link", Icon: LinkIcon },
  { id: "text", label: "Text", Icon: TextIcon },
  { id: "pdf", label: "PDF", Icon: FileIcon },
  { id: "multi", label: "Compare", Icon: LayersIcon },
];

const MAX_SOURCES = 4;
const isYouTube = (url) => /^(https?:\/\/)?((www|m|music)\.)?(youtube\.com|youtu\.be)\//i.test(url.trim());

const Composer = ({ options, onOptionsChange, onSubmit, onStop, busy, prefill, onShowPrivacy }) => {
  const [tab, setTab] = useState(prefill?.tab || "url");
  const [url, setUrl] = useState(prefill?.url || "");
  const [text, setText] = useState(prefill?.text || "");
  const [title, setTitle] = useState(prefill?.title || "");
  const [file, setFile] = useState(null);
  const [links, setLinks] = useState(["", ""]);
  const [mode, setMode] = useState("compare");
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef(null);

  const setOpt = (key, value) => onOptionsChange({ ...options, [key]: value });
  const filledLinks = links.map((l) => l.trim()).filter(Boolean);
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const canSubmit =
    (tab === "url" && url.trim()) ||
    (tab === "text" && words >= 20) ||
    (tab === "pdf" && file) ||
    (tab === "multi" && filledLinks.length >= 2);

  const submit = (e) => {
    e.preventDefault();
    if (busy || !canSubmit) return;
    if (tab === "url") onSubmit({ type: "url", url: url.trim() });
    if (tab === "text") onSubmit({ type: "text", text, title: title.trim() });
    if (tab === "pdf") onSubmit({ type: "pdf", file });
    if (tab === "multi") onSubmit({ type: "multi", urls: filledLinks, mode });
  };

  const pickFile = (f) => {
    if (f && (f.type === "application/pdf" || /\.pdf$/i.test(f.name))) setFile(f);
  };

  return (
    <form onSubmit={submit} className="flex flex-col w-full gap-3 text-left">
      {/* Source tabs */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="What to summarize">
        {TABS.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={tab === id ? "tab_btn tab_btn_active" : "tab_btn"}
          >
            <Icon /> {label}
          </button>
        ))}
      </div>

      {tab === "url" && (
        <div className="relative flex justify-center items-center">
          <span className="absolute left-0 ml-3 text-gray-500 pointer-events-none">
            {isYouTube(url) ? <VideoIcon className="w-5 h-5 text-red-600" /> : <LinkIcon className="w-5 h-5" />}
          </span>
          <input
            type="url"
            placeholder="Paste an article, PDF or YouTube link"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            required
            autoFocus
            className="url_input peer"
            aria-label="Link to summarize"
          />
          <button type="submit" disabled={busy || !canSubmit} className="submit_btn peer-focus:border-gray-700 peer-focus:text-gray-700" aria-label="Summarize">
            ↵
          </button>
        </div>
      )}

      {tab === "text" && (
        <div className="flex flex-col gap-2">
          <input type="text" placeholder="Title (optional)" value={title} onChange={(e) => setTitle(e.target.value)} className="text_input" aria-label="Title" />
          <textarea
            placeholder="Paste an article, email, transcript or any text…"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={7}
            className="text_input resize-y min-h-[140px]"
            aria-label="Text to summarize"
          />
          <p className="text-xs text-gray-300 font-satoshi">
            {words.toLocaleString()} words{words > 0 && words < 20 ? " · add a little more text" : ""}
          </p>
        </div>
      )}

      {tab === "pdf" && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            pickFile(e.dataTransfer.files?.[0]);
          }}
          onClick={() => fileInput.current?.click()}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), fileInput.current?.click())}
          role="button"
          tabIndex={0}
          aria-label="Choose a PDF"
          className={`drop_zone ${dragging ? "border-orange-500 bg-white/90" : ""}`}
        >
          <input ref={fileInput} type="file" accept="application/pdf,.pdf" className="hidden" onChange={(e) => pickFile(e.target.files?.[0])} />
          <FileIcon className="w-7 h-7 text-gray-500" />
          {file ? (
            <div className="flex items-center gap-2">
              <span className="font-satoshi font-semibold text-gray-700 truncate max-w-[260px]">{file.name}</span>
              <button
                type="button"
                className="text-gray-500 hover:text-gray-800"
                onClick={(e) => {
                  e.stopPropagation();
                  setFile(null);
                }}
                aria-label="Remove file"
              >
                <XIcon />
              </button>
            </div>
          ) : (
            <span className="font-satoshi text-gray-600 text-sm">Drop a PDF here or click to choose one</span>
          )}
          <span className="text-xs text-gray-500">Read in your browser · the file isn&apos;t uploaded</span>
        </div>
      )}

      {tab === "multi" && (
        <div className="flex flex-col gap-2">
          <div className="flex gap-1.5" role="radiogroup" aria-label="Combine or compare">
            {[
              ["compare", "Compare", "Where the sources agree and differ"],
              ["combine", "Combine", "One summary of all sources"],
            ].map(([id, label, hint]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={mode === id}
                title={hint}
                onClick={() => setMode(id)}
                className={mode === id ? "chip chip_active" : "chip"}
              >
                {label}
              </button>
            ))}
            <span className="text-xs text-gray-300 font-satoshi self-center ml-1">
              {mode === "compare" ? "Where the sources agree and differ" : "One summary of all sources"}
            </span>
          </div>
          {links.map((link, i) => (
            <div key={i} className="relative flex items-center">
              <span className="absolute left-0 ml-3 text-[11px] font-bold text-gray-500 pointer-events-none">S{i + 1}</span>
              <input
                type="url"
                placeholder={`Link ${i + 1}${i < 2 ? "" : " (optional)"}`}
                value={link}
                onChange={(e) => setLinks(links.map((l, j) => (j === i ? e.target.value : l)))}
                className="url_input"
                aria-label={`Source ${i + 1} link`}
              />
              {links.length > 2 && (
                <button
                  type="button"
                  onClick={() => setLinks(links.filter((_, j) => j !== i))}
                  className="absolute right-0 mr-3 text-gray-400 hover:text-gray-700"
                  aria-label={`Remove source ${i + 1}`}
                >
                  <XIcon />
                </button>
              )}
            </div>
          ))}
          {links.length < MAX_SOURCES && (
            <button type="button" onClick={() => setLinks([...links, ""])} className="self-start flex items-center gap-1 text-xs text-gray-300 hover:text-white font-satoshi">
              <PlusIcon className="w-3.5 h-3.5" /> Add another link
            </button>
          )}
        </div>
      )}

      {/* Summary options */}
      <div className="options_bar">
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Summary style">
          {STYLES.map((s) => (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={options.style === s.id}
              disabled={tab === "multi" && mode === "compare"}
              onClick={() => setOpt("style", s.id)}
              className={options.style === s.id && !(tab === "multi" && mode === "compare") ? "chip chip_active" : "chip"}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <select value={options.length} onChange={(e) => setOpt("length", e.target.value)} className="select_input" aria-label="Length">
            {LENGTHS.map((l) => (
              <option key={l.id} value={l.id}>{l.label}</option>
            ))}
          </select>
          <select value={options.language} onChange={(e) => setOpt("language", e.target.value)} className="select_input" aria-label="Summary language">
            {LANGUAGES.map((l) => (
              <option key={l.name} value={l.name}>{l.name}</option>
            ))}
          </select>
        </div>
      </div>

      {tab !== "url" && (
        <button type="submit" disabled={busy || !canSubmit} className="primary_btn">
          {tab === "multi" ? (mode === "compare" ? "Compare sources" : "Combine sources") : "Summarize"}
        </button>
      )}
      {busy ? (
        <button type="button" onClick={onStop} className="self-center flex items-center gap-1.5 text-sm text-gray-300 hover:text-white font-satoshi">
          <StopIcon className="w-3.5 h-3.5" /> Stop
        </button>
      ) : (
        <p className="text-[11px] text-gray-400 font-satoshi text-center">
          Content is sent to AI services to be summarized.{" "}
          <button type="button" onClick={onShowPrivacy} className="underline hover:text-white">
            Privacy
          </button>
        </p>
      )}
    </form>
  );
};

export default Composer;
