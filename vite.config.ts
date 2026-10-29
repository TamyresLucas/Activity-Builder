import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { handleChat } from './api/chat.ts'
import { fallbacksFromEnv, type FallbackConfig } from './server/openrouter.ts'
import { braintrustFromEnv, type BraintrustConfig } from './server/braintrust.ts'

/** Serves POST /api/chat in `pnpm dev` the way the Vercel function does in production, with the keys read from .env.local. */
function geminiDevApi(key: string | undefined, fallback: FallbackConfig[], braintrust?: BraintrustConfig): Plugin {
  return {
    name: 'gemini-dev-api',
    configureServer(server) {
      server.middlewares.use('/api/chat', (req, res) => {
        const send = (status: number, body: unknown) => {
          res.statusCode = status
          res.setHeader('content-type', 'application/json')
          res.end(JSON.stringify(body))
        }
        if (req.method !== 'POST') return send(405, { error: 'method_not_allowed' })
        let raw = ''
        req.on('data', (chunk) => {
          raw += chunk
        })
        req.on('end', () => {
          let input: unknown
          try {
            input = JSON.parse(raw)
          } catch {
            return send(400, { error: 'bad_request' })
          }
          void handleChat(input, key, fallback, braintrust).then((result) => send(result.status, result.body))
        })
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  // The key is a server-side variable (GEMINI_API_KEY): no VITE_ prefix, so it is never bundled into the page.
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react(), tailwindcss(), geminiDevApi(env.GEMINI_API_KEY, fallbacksFromEnv(env), braintrustFromEnv(env))],
    // The preview tool assigns a free port through PORT; a plain `pnpm dev` keeps Vite's default (5173).
    server: process.env.PORT ? { port: Number(process.env.PORT) } : undefined,
  }
})
