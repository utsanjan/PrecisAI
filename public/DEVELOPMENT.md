# Developing PrecisAI

[![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat&logo=vite&logoColor=white)](https://vite.dev/)
[![React](https://img.shields.io/badge/React-20232A?style=flat&logo=react&logoColor=61DAFB)](https://react.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=flat&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare_Workers-F38020?style=flat&logo=cloudflare&logoColor=white)](https://workers.cloudflare.com/)
[![Vercel](https://img.shields.io/badge/Hosted_on-Vercel-000000?style=flat&logo=vercel&logoColor=white)](https://vercel.com/)

How to run, test, and deploy PrecisAI yourself. For how to use the app, see the [README](README.md).

## 🔧 Running locally

```bash
npm install
cp .env.example .env   # then add your keys
npm run dev            # http://localhost:5173 (runs the API routes too)
npx wrangler dev       # optional: run the API in the Cloudflare Workers runtime on :8787
```

### Environment variables

| Variable | Needed for | Free plan |
|---|---|---|
| `GROQ_API_KEY` | AI summaries (tried first) | [console.groq.com](https://console.groq.com/keys) |
| `OPENROUTER_API_KEY` | AI summaries (2nd) | [openrouter.ai](https://openrouter.ai/settings/keys) |
| `ZAI_API_KEY` | AI summaries (3rd) | [z.ai](https://z.ai/manage-apikey/apikey-list) |
| `SUPADATA_API_KEY` | YouTube transcripts | [supadata.ai](https://dash.supadata.ai) |
| `JINA_API_KEY` | Optional: higher page-reading limits and links to PDF files (web pages are read directly if Jina is busy) | [jina.ai/reader](https://jina.ai/reader) |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Optional: rate limits and cache shared by all server instances | [upstash.com](https://console.upstash.com/redis) |

> [!IMPORTANT]
> At least one AI key is required. With several, PrecisAI moves on to the next service whenever one is busy or out of free requests.

**Optional overrides:** `GROQ_MODEL`, `OPENROUTER_MODEL` (a comma-separated list), `ZAI_MODEL` and `ZAI_BASE_URL`.

## 🚀 Deployment

The website and the API are deployed separately, and **all API keys live in GitHub secrets**.

| Part | Where it runs | How it's deployed |
|---|---|---|
| **Website** | Vercel | Vercel builds it from this repository on every push to `main`. It needs no environment variables in Vercel. |
| **API** (`api/`, run by `worker/index.js`) | A free **Cloudflare Worker** | Deployed by the **Deploy API** GitHub Actions workflow, which uploads the keys from GitHub secrets. |

### One-time setup

1. **Create a Cloudflare account.** Sign up for free at [cloudflare.com](https://dash.cloudflare.com/sign-up). Under **Workers & Pages**, choose your `workers.dev` subdomain.
2. **Create an API token.** Go to **My Profile → API Tokens → Create Token** and use the **"Edit Cloudflare Workers"** template. Copy your **Account ID** from the Workers & Pages overview.
3. **Add repository secrets.** In this GitHub repository, go to **Settings → Secrets and variables → Actions** and add:
   - `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`
   - at least one of `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `ZAI_API_KEY`
   - optionally `SUPADATA_API_KEY`, `JINA_API_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`
4. **Run the workflow.** Go to **Actions → Deploy API → Run workflow**. It prints the Worker address:

   ```text
   https://precisai-api.<your-subdomain>.workers.dev
   ```

5. **Point the app at the API.** Put that address in `.env.production` as `VITE_API_BASE=…`, and in `extension/config.js` as `API_URL`. Commit and push, and Vercel rebuilds the website using it.

### After setup

- **Changing a key:** update the GitHub secret and re-run **Deploy API**.
- **Automatic deploys:** the workflow also runs on its own whenever the API code changes.
- **Allowed websites:** the websites allowed to call the API are listed in `wrangler.toml` (`ALLOWED_ORIGINS`).

> [!WARNING]
> Removing a secret from GitHub doesn't remove it from the Worker. Delete it in the Cloudflare dashboard.

## ✅ Checks

```bash
npm run lint   # ESLint
npm test       # unit tests (no API keys needed)
npm run build
```

GitHub Actions runs all three on every push and pull request.

## 🧩 Browser extension

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose the `extension/` folder.
3. To use it against your local server, set `APP_URL` in `extension/config.js` to `http://localhost:5173`.

## 💻 Technologies used

| Technology | Role |
|---|---|
| **React + Vite + Tailwind CSS** | The interface |
| **Cloudflare Workers** (`api/`, `worker/`) | Article reading, AI calls, caching, and rate limiting. Keys come from GitHub secrets |
| **Vercel** | Hosts the website |
| **Groq, OpenRouter and Z.ai** | Free open models (GPT-OSS, Nemotron, Gemma, GLM) |
| **Jina Reader** | Turns web pages and PDFs into clean text |
| **Supadata** | YouTube transcripts |
| **PDF.js** | Reads PDFs in the browser |
| **Upstash Redis** (optional) | Shared rate limits and cache |

## 🤝 Contributing

1. Fork the repository.
2. Create a branch: `git checkout -b feature/your-feature`
3. Make your changes and run the checks above.
4. Commit, push the branch, and open a pull request.
