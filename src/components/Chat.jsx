import { useEffect, useRef, useState } from "react";
import Markdown from "./Markdown";
import { useCitations } from "./Citations";
import { streamPost } from "../lib/api";
import { SendIcon } from "./Icons";

const QUICK_QUESTIONS = [
  { label: "Main claims", q: "What are the main claims, and what evidence is given for each?" },
  { label: "Notable quotes", q: "List the most notable quotes, word for word, with who said them if known." },
  { label: "Bias check", q: "Is this one-sided or missing important context? Point out any loaded language, unsupported claims or perspectives that aren't represented." },
  { label: "Explain simply", q: "Explain the main idea simply, as if to a 12-year-old." },
  { label: "Action items", q: "What practical actions or next steps does this suggest for the reader?" },
];

const Chat = ({ item, language, onUpdate }) => {
  const [messages, setMessages] = useState(item.chat || []);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const abortRef = useRef(null);
  const endRef = useRef(null);
  const { renderCite, panel, closePanel } = useCitations(item);

  useEffect(() => {
    setMessages(item.chat || []);
    setError("");
    closePanel();
    return () => abortRef.current?.abort();
  }, [item.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (messages.length) endRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [messages]);

  const ask = async (question) => {
    const q = question.trim();
    if (!q || busy) return;
    setInput("");
    setError("");
    const history = [...messages, { role: "user", content: q }];
    setMessages([...history, { role: "assistant", content: "" }]);
    setBusy(true);
    abortRef.current = new AbortController();
    try {
      const answer = await streamPost(
        "/api/chat",
        { text: item.text, title: item.title, summary: item.summary, language, messages: history },
        (t) => setMessages([...history, { role: "assistant", content: t }]),
        abortRef.current.signal
      );
      const final = [...history, { role: "assistant", content: answer }];
      setMessages(final);
      onUpdate({ ...item, chat: final });
    } catch (err) {
      setMessages(history.slice(0, -1));
      setInput(q);
      if (err.name !== "AbortError") setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="flex flex-col gap-3 w-full text-left no_print" aria-label="Ask about this content" aria-busy={busy}>
      <h2 className="font-satoshi font-bold text-gray-300 text-xl">
        Ask <span className="orange_gradient">PrecisAI</span>
      </h2>

      {messages.length > 0 && (
        <div className="flex flex-col gap-2">
          {messages.map((m, i) =>
            m.role === "user" ? (
              <div key={i} className="chat_user">{m.content}</div>
            ) : (
              <div key={i} className="chat_ai">
                {m.content ? (
                  <Markdown text={m.content} renderCite={busy && i === messages.length - 1 ? undefined : renderCite} />
                ) : (
                  <span className="text-gray-500">Thinking…</span>
                )}
              </div>
            )
          )}
          {panel}
          <div ref={endRef} />
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        {QUICK_QUESTIONS.map(({ label, q }) => (
          <button key={label} type="button" className="chip" disabled={busy} onClick={() => ask(q)}>
            {label}
          </button>
        ))}
      </div>

      <form
        className="relative flex items-center"
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask anything about this…"
          className="url_input !pl-4 peer"
          aria-label="Your question"
        />
        <button type="submit" disabled={busy || !input.trim()} className="submit_btn peer-focus:border-gray-700 peer-focus:text-gray-700" aria-label="Ask">
          <SendIcon className="w-3.5 h-3.5" />
        </button>
      </form>
      {error && <p className="text-sm text-orange-300 font-satoshi">{error}</p>}
    </section>
  );
};

export default Chat;
