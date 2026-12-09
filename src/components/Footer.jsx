import { XIcon } from "./Icons";

const SERVICES = [
  ["Jina Reader", "reads the web pages and online PDFs you link to"],
  ["Supadata", "fetches YouTube transcripts"],
  ["Groq, OpenRouter and Z.ai", "AI services that write summaries and answers; some run outside your country, including in China (Z.ai)"],
];

export function PrivacyDialog({ dialogRef }) {
  return (
    <dialog ref={dialogRef} className="privacy_dialog" aria-labelledby="privacy-title" onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
      <div className="p-5 text-left">
        <div className="flex items-start justify-between gap-4">
          <h2 id="privacy-title" className="font-satoshi font-bold text-xl text-gray-900">
            Privacy at <span className="orange_gradient">PrecisAI</span>
          </h2>
          <button type="button" onClick={() => dialogRef.current?.close()} className="text-gray-500 hover:text-gray-900" aria-label="Close">
            <XIcon className="w-5 h-5" />
          </button>
        </div>
        <div className="mt-3 space-y-3 text-sm text-gray-700 font-inter leading-relaxed">
          <p>
            <strong>No accounts, no tracking.</strong> PrecisAI doesn&apos;t use cookies or analytics. To make repeat requests
            faster, fetched pages and finished summaries are cached for up to a day, without anything that identifies you.
          </p>
          <div>
            <p>To summarize something, its text is sent to these services:</p>
            <ul className="list-disc pl-5 mt-1 space-y-1">
              {SERVICES.map(([name, what]) => (
                <li key={name}>
                  <strong>{name}</strong>: {what}.
                </li>
              ))}
            </ul>
            <p className="mt-1">They may keep it under their own privacy policies, so avoid pasting confidential or personal information.</p>
          </div>
          <p>
            <strong>PDFs you upload</strong> are read inside your browser. Only the extracted text is sent for summarizing.
          </p>
          <p>
            <strong>Your history</strong> stays in this browser (local storage). Clearing it, or your browser data, deletes it.
          </p>
          <p>
            <strong>Share links</strong> contain the summary itself in the link, so anyone with the link can read it.
            Creating one doesn&apos;t upload anything.
          </p>
          <p>
            Summaries are written by AI and can contain mistakes. Use the numbered source links to check important points.
          </p>
        </div>
      </div>
    </dialog>
  );
}

export default function Footer({ onShowPrivacy }) {
  return (
    <footer className="w-full max-w-2xl pb-10 flex flex-col items-center gap-2 text-xs text-gray-400 font-satoshi no_print">
      <p>AI summaries can contain mistakes. Check important points against the source.</p>
      <p className="flex gap-3">
        <button type="button" className="underline hover:text-white" onClick={onShowPrivacy}>
          Privacy
        </button>
        <a className="underline hover:text-white" href="https://github.com/utsanjan/PrecisAI" target="_blank" rel="noreferrer">
          Source code
        </a>
      </p>
    </footer>
  );
}
