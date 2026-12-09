import { useState } from "react";
import { canShowCitations, resolveCitation } from "../lib/citations";
import { XIcon } from "./Icons";

/**
 * Citation badges plus the panel that shows the cited passage.
 * Returns { renderCite, panel }: pass renderCite to <Markdown>, render panel below it.
 */
export function useCitations(item) {
  const [active, setActive] = useState(null);
  const enabled = canShowCitations(item);

  const renderCite = enabled
    ? (ids, key) => (
        <span key={key} className="whitespace-nowrap">
          {/* Long citation lists are trimmed to the first three. */}
          {ids.length > 3 && <span className="sr-only">{`Cites ${ids.length} passages.`}</span>}
          {ids.slice(0, 3).map((id) => {
            const c = resolveCitation(item, id);
            if (!c) return null;
            const isActive = active?.id === c.id;
            return (
              <button
                key={id}
                type="button"
                className={isActive ? "cite_badge cite_badge_active" : "cite_badge"}
                onClick={() => setActive(isActive ? null : c)}
                aria-label={`Show source ${c.label}`}
                aria-expanded={isActive}
              >
                {c.label}
              </button>
            );
          })}
          {ids.length > 3 && <span className="text-[10px] text-gray-500 ml-0.5">+{ids.length - 3}</span>}
        </span>
      )
    : undefined;

  const panel = active && (
    <div className="source_panel" role="region" aria-label="Cited passage">
      <div className="flex items-center justify-between gap-2 mb-1">
        <span className="text-[11px] font-bold uppercase tracking-wide text-gray-500">
          {active.title ? `Source ${active.label}` : `Passage ${active.label}`}
        </span>
        <button type="button" onClick={() => setActive(null)} className="text-gray-400 hover:text-gray-700" aria-label="Close passage">
          <XIcon className="w-3.5 h-3.5" />
        </button>
      </div>
      {active.title && <p className="font-satoshi font-semibold text-gray-800 text-sm">{active.title}</p>}
      {active.passage && <p className="text-xs text-gray-700 leading-relaxed whitespace-pre-line line-clamp-[10]">{active.passage}</p>}
      {!active.passage && !active.title && (
        <p className="text-xs text-gray-500">This passage isn&apos;t saved on this device. Open the source to read it.</p>
      )}
      {active.href && (
        <a href={active.href} target="_blank" rel="noreferrer" className="inline-block mt-1.5 text-xs font-semibold text-blue-700 hover:underline">
          {active.hrefLabel || "Open source"} ↗
        </a>
      )}
    </div>
  );

  return { renderCite, panel, closePanel: () => setActive(null) };
}
