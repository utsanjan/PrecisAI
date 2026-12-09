// Renders AI Markdown as React elements (no raw HTML). Citations are drawn
// by renderCite(ids, key), or hidden when it isn't given.
import { parseBlocks, parseInline } from "../lib/markdown";

function Inline({ text, renderCite }) {
  return parseInline(text).map((t, i) => {
    switch (t.type) {
      case "strong":
        return <strong key={i}>{t.text}</strong>;
      case "em":
        return <em key={i}>{t.text}</em>;
      case "code":
        return <code key={i} className="md_code">{t.text}</code>;
      case "cite":
        return renderCite ? renderCite(t.ids, i) : null;
      default:
        return t.text;
    }
  });
}

export default function Markdown({ text, renderCite }) {
  return (
    <div className="md">
      {parseBlocks(text).map((b, i) => {
        if (b.type === "h") return <h3 key={i}><Inline text={b.text} /></h3>;
        if (b.type === "p") return <p key={i}><Inline text={b.text} renderCite={renderCite} /></p>;
        const Tag = b.type;
        return (
          <Tag key={i}>
            {b.items.map((item, j) => (
              <li key={j}><Inline text={item} renderCite={renderCite} /></li>
            ))}
          </Tag>
        );
      })}
    </div>
  );
}
