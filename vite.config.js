import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// Runs the Vercel functions in api/ during `npm run dev`, so localhost
// behaves like production and API keys stay server-side.
const devApi = () => ({
  name: 'dev-api',
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      const match = req.url.match(/^\/api\/([a-z-]+)(?:\?|$)/)
      if (!match) return next()
      try {
        const mod = await server.ssrLoadModule(`/api/${match[1]}.js`)
        await mod.default(req, res)
      } catch (err) {
        console.error(err)
        res.statusCode = 404
        res.end(JSON.stringify({ error: `No API route /api/${match[1]}` }))
      }
    })
  },
})

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // Expose .env values (including non-VITE_ ones) to the API code via process.env.
  // They are never bundled into the browser code.
  Object.assign(process.env, loadEnv(mode, process.cwd(), ''))
  return {
    plugins: [react(), devApi()],
  }
})
