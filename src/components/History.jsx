import { useState } from "react";
import { styleLabel } from "../lib/options";
import { faviconUrl } from "../lib/history";
import { FileIcon, LayersIcon, SearchIcon, TextIcon, TrashIcon, VideoIcon } from "./Icons";

const KIND_ICON = { video: VideoIcon, pdf: FileIcon, text: TextIcon, multi: LayersIcon };

function timeAgo(ts) {
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  return d < 30 ? `${d}d ago` : new Date(ts).toLocaleDateString();
}

const History = ({ items, activeId, onOpen, onDelete, onClear }) => {
  const [query, setQuery] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  if (!items.length) return null;

  const q = query.trim().toLowerCase();
  const shown = q
    ? items.filter((it) => [it.title, it.site, it.url, it.summary].some((f) => f?.toLowerCase().includes(q)))
    : items;

  return (
    <section className="flex flex-col gap-2 w-full text-left no_print" aria-label="History">
      <div className="flex items-center justify-between">
        <h2 className="font-satoshi font-bold text-gray-300 text-sm uppercase tracking-wide">History</h2>
        {confirmClear ? (
          <span className="flex gap-2 text-xs font-satoshi">
            <button className="text-orange-300 hover:text-orange-200 font-semibold" onClick={() => { onClear(); setConfirmClear(false); }}>
              Delete all {items.length}
            </button>
            <button className="text-gray-300 hover:text-white" onClick={() => setConfirmClear(false)}>Cancel</button>
          </span>
        ) : (
          <button className="text-xs text-gray-400 hover:text-white font-satoshi" onClick={() => setConfirmClear(true)}>Clear all</button>
        )}
      </div>

      {items.length > 3 && (
        <div className="relative">
          <SearchIcon className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search your summaries"
            className="url_input !py-2"
            aria-label="Search history"
          />
        </div>
      )}

      <div className="flex flex-col gap-1 max-h-72 overflow-y-auto pr-1">
        {shown.map((it) => {
          const icon = it.url && it.kind !== "video" && it.kind !== "multi" ? faviconUrl(it.url) : null;
          const Icon = KIND_ICON[it.kind];
          return (
            <div
              key={it.id}
              onClick={() => onOpen(it)}
              onKeyDown={(e) => e.key === "Enter" && onOpen(it)}
              role="button"
              tabIndex={0}
              className={`link_card group ${it.id === activeId ? "ring-2 ring-orange-500/70" : ""}`}
            >
              <div className="copy_btn shrink-0">
                {icon ? (
                  <img src={icon} alt="" className="w-4 h-4" />
                ) : (
                  Icon && <Icon className={`w-4 h-4 ${it.kind === "video" ? "text-red-600" : "text-gray-600"}`} />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-satoshi text-blue-700 font-medium text-sm truncate">{it.title}</p>
                <p className="text-xs text-gray-500 truncate font-inter">
                  {[it.site, it.kind === "multi" ? (it.mode === "compare" ? "Comparison" : "Combined") : styleLabel(it.style), it.language !== "English" && it.language, timeAgo(it.createdAt)].filter(Boolean).join(" · ")}
                </p>
              </div>
              <button
                type="button"
                className="p-1.5 rounded text-gray-400 hover:text-red-600 opacity-60 group-hover:opacity-100"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(it.id);
                }}
                aria-label={`Delete ${it.title}`}
              >
                <TrashIcon />
              </button>
            </div>
          );
        })}
        {!shown.length && <p className="text-sm text-gray-400 font-satoshi py-2">No summaries match “{query}”.</p>}
      </div>
    </section>
  );
};

export default History;
