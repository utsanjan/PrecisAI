import { useEffect, useState } from "react";
import { logo } from "../assets";

const GitHubMark = () => (
  <svg viewBox="0 0 16 16" className="w-4 h-4" fill="currentColor" aria-hidden="true">
    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
  </svg>
);

const HeartIcon = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor" aria-hidden="true">
    <path d="M12 21s-6.7-4.35-9.33-8.1C.73 10.12 1.5 6.2 4.6 5.08c2.05-.74 4.07.1 5.4 1.82l2 2.1 2-2.1c1.33-1.72 3.35-2.56 5.4-1.82 3.1 1.12 3.87 5.04 1.93 7.82C18.7 16.65 12 21 12 21z" />
  </svg>
);

const Hero = () => {
  // Offer "Install" when the browser supports installing the app (PWA).
  const [installPrompt, setInstallPrompt] = useState(null);
  useEffect(() => {
    const onPrompt = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", () => setInstallPrompt(null));
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  const install = async () => {
    installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  return (
    <header className="w-full flex justify-center items-center flex-col no_print">
      <nav className="flex justify-between items-center w-full mb-10 pt-3">
        <img src={logo} alt="PrecisAI" className="w-28 object-contain" />
        <div className="flex items-center gap-2">
          {installPrompt && (
            <button type="button" onClick={install} className="install_btn" aria-label="Install app">
              <span className="sm:hidden">Install</span>
              <span className="hidden sm:inline">Install app</span>
            </button>
          )}
          <div className="flex">
            <a href="https://github.com/utsanjan/PrecisAI" target="_blank" rel="noreferrer" className="github_btn">
              <GitHubMark />
              GitHub
            </a>
            <a
              href="https://github.com/sponsors/utsanjan"
              target="_blank"
              rel="noreferrer"
              className="sponsor_btn"
              aria-label="Sponsor PrecisAI on GitHub"
              title="Sponsor"
            >
              <HeartIcon />
            </a>
          </div>
        </div>
      </nav>

      <h1 className="head_text">
        Summarize Anything <br className="max-md:hidden" />
        <span className="orange_gradient">with PrecisAI.</span>
      </h1>
      <h2 className="desc">
        Articles, YouTube videos, PDFs or any text, turned into clear summaries in seconds. Pick a style and
        language, then ask follow-up questions, listen, export or share.
      </h2>
    </header>
  );
};

export default Hero;
