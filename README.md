<a href="https://precisai.vercel.app/"><img src="https://cutt.ly/HrttZKP7"></a>
# 🧠 PrecisAI - Article Summarizer

[![Vercel Deploy](https://deploy-badge.vercel.app/vercel/precisai)](https://precisai.vercel.app/)‎ ‎
[![Buy Me A Coffee](https://img.shields.io/badge/Buy_Me_A_Coffee-FFDD00?style=flat&logo=buy-me-a-coffee&logoColor=black)](https://www.buymeacoffee.com/utsanjan)‎ ‎
[![](https://dcbadge.limes.pink/api/server/uavTPkr?style=flat)](https://discord.gg/bvzTHWnD3n)‎ ‎‎
[![](https://img.shields.io/github/languages/top/utsanjan/LockURL?color=light%20green&style=flat)](https://github.com/utsanjan/PrecisAI)‎ ‎
[![](https://img.shields.io/github/languages/count/utsanjan/LockURL?style=flat)](https://github.com/utsanjan/LockURL/search?l=shell)‎ ‎

PrecisAI turns articles, YouTube videos, PDFs and any text into clear summaries in seconds. Pick a summary style and language, then ask follow-up questions, listen to the summary, export it or share it. It's built with React and Vite, with serverless functions on Vercel and free AI models behind them.

## ✨ Features
- **Summarize anything**: web articles, online PDFs, YouTube videos (from their transcripts), uploaded PDFs (read in your browser, never uploaded) and pasted text.
- **Long documents**: anything too long for one pass (books, reports, long videos) is condensed section by section, then summarized as a whole.
- **Linked to the source**: every point carries a citation. Click it to see the exact passage, open the page at that spot, or jump to that moment in the video.
- **Compare or combine**: give 2–4 links and get where they agree and differ, or one merged summary.
- **Summary styles**: TL;DR, bullet points, key takeaways (with main claims and notable quotes) or detailed, in short, medium or long.
- **15 languages**: summarize content in any of them, whatever language it was written in.
- **Live streaming**: the summary appears word by word as it's written.
- **Ask PrecisAI**: ask follow-up questions about the content, with one-click main claims, notable quotes, bias check, simple explanation and action items.
- **Source details**: site, publish date, reading time and minutes saved.
- **Export and share**: copy, download as Markdown, save as PDF, or copy a share link that carries the summary itself (nothing is stored on a server).
- **Listen**: the browser reads the summary aloud in its language.
- **Searchable history**: kept in your browser, with titles, icons, delete and clear all.
- **Installable app**: install PrecisAI on desktop or mobile and share links into it from other apps.
- **Browser extension**: summarize the page you're reading from the toolbar or the right-click menu (see `extension/`).

## 📖 Usage
1. Open [precisai.vercel.app](https://precisai.vercel.app/).
2. Paste a link, paste text, or drop in a PDF.
3. Choose a style, length and language, then press Summarize.

## 🛠️ Running locally
```bash
npm install
cp .env.example .env   # then add your keys
npm run dev            # http://localhost:5173 (runs the API routes too)
npx wrangler dev       # optional: run the API in the Cloudflare Workers runtime on :8787
```

| Variable | Needed for | Free plan |
|---|---|---|
| `GROQ_API_KEY` | AI summaries (tried first) | [console.groq.com](https://console.groq.com) |
| `OPENROUTER_API_KEY` | AI summaries (2nd) | [openrouter.ai](https://openrouter.ai) |
| `ZAI_API_KEY` | AI summaries (3rd) | [z.ai](https://z.ai) |
| `SUPADATA_API_KEY` | YouTube transcripts | [supadata.ai](https://supadata.ai) |
| `JINA_API_KEY` | Optional: higher page-reading limits (pages are read directly if Jina is busy) | [jina.ai/reader](https://jina.ai/reader) |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Rate limits and cache shared by all server instances (optional) | [upstash.com](https://upstash.com) |

At least one AI key is required. With several, PrecisAI moves on to the next service whenever one is busy or out of free requests. Optional overrides: `GROQ_MODEL`, `OPENROUTER_MODEL` (a comma-separated list), `ZAI_MODEL` and `ZAI_BASE_URL`.

## 🚀 Deployment

The website and the API are deployed separately, and **all API keys live in GitHub secrets**:

- **Website**: Vercel builds it from this repo on every push to `main`, as before. It needs no environment variables in Vercel.
- **API** (`api/`, run by `worker/index.js`): a free **Cloudflare Worker**, deployed by the **Deploy API** GitHub Actions workflow, which uploads the keys from GitHub secrets.

One-time setup:
1. Create a free account at [cloudflare.com](https://dash.cloudflare.com/sign-up). Under **Workers & Pages**, choose your `workers.dev` subdomain.
2. Create an API token: **My Profile → API Tokens → Create Token → "Edit Cloudflare Workers"** template. Copy your **Account ID** from the Workers & Pages overview.
3. In this GitHub repo, go to **Settings → Secrets and variables → Actions** and add these repository secrets:
   - `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`
   - at least one of `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `ZAI_API_KEY`
   - optionally `SUPADATA_API_KEY`, `JINA_API_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`
4. Run the workflow: **Actions → Deploy API → Run workflow**. It prints the Worker address, `https://precisai-api.<your-subdomain>.workers.dev`.
5. Put that address in `.env.production` as `VITE_API_BASE=…`, and in `extension/config.js` as `API_URL`. Commit and push, and Vercel rebuilds the website using it.

After that, changing a key means updating the GitHub secret and re-running **Deploy API**. The workflow also runs on its own whenever the API code changes. Removing a secret from GitHub doesn't remove it from the Worker; delete it in the Cloudflare dashboard. The websites allowed to call the API are listed in `wrangler.toml` (`ALLOWED_ORIGINS`).

### Checks
```bash
npm run lint   # ESLint
npm test       # unit tests (no API keys needed)
npm run build
```
GitHub Actions runs all three on every push and pull request.

### Browser extension
1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose the `extension/` folder.
3. To use it against your local server, set `APP_URL` in `extension/config.js` to `http://localhost:5173`.

## 💻 Technologies Used
- **React + Vite + Tailwind CSS**: the interface.
- **Cloudflare Workers** (`api/`, `worker/`): article reading, AI calls, caching and rate limiting. Keys come from GitHub secrets.
- **Vercel**: hosts the website.
- **Groq, OpenRouter and Z.ai**: free open models (GPT-OSS, Nemotron, Gemma, GLM).
- **Jina Reader**: turns web pages and PDFs into clean text.
- **Supadata**: YouTube transcripts.
- **PDF.js**: reads PDFs in the browser.
- **Upstash Redis** (optional): shared rate limits and cache.

## 🤝 Contributing

Contributions are welcome! Please follow these steps to contribute:

1. Fork the repository.
2. Create a new branch:
    ```bash
    git checkout -b feature/YourFeatureName
    ```
3. Make your changes.
4. Commit your changes:
    ```bash
    git commit -m 'Add some feature'
    ```
5. Push to the branch:
    ```bash
    git push origin feature/YourFeatureName
    ```
6. Open a pull request.

## 🙌 Acknowledgements
- [Groq](https://groq.com/), [OpenRouter](https://openrouter.ai/) and [Z.ai](https://z.ai/) for free access to open models.
- [Jina AI Reader](https://jina.ai/reader/) for page extraction and [Supadata](https://supadata.ai/) for YouTube transcripts.


## 📧 Contact
Have questions or suggestions? Feel free to reach out at [utsanjan@dynasage.com](mailto:utsanjan@dynasage.com).
Thank you for visiting DynaSage! Let's explore the future of technology together.
