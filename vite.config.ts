import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { handleChat } from './api/chat.ts'
import { handleFeedback } from './api/feedback.ts'
import { braintrustFromEnv, type BraintrustConfig } from './server/braintrust.ts'

/** Serves POST /api/chat and POST /api/feedback in `pnpm dev` the way the Vercel functions do in production, with the Braintrust key read from .env.local. */
function devApi(braintrust?: BraintrustConfig): Plugin {
  const routes: Record<string, (input: unknown) => Promise<{ status: number; body: unknown }>> = {
    '/api/chat': (input) => handleChat(input, braintrust),
    '/api/feedback': (input) => handleFeedback(input, braintrust),
  }
  return {
    name: 'dev-api',
    configureServer(server) {
      for (const [path, handle] of Object.entries(routes))
        server.middlewares.use(path, (req, res) => {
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
            void handle(input).then((result) => send(result.status, result.body))
          })
        })
    },
  }
}

export default defineConfig(({ mode }) => {
  // The key is a server-side variable (BRAINTRUST_API_KEY): no VITE_ prefix, so it is never bundled into the page.
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react(), tailwindcss(), devApi(braintrustFromEnv(env))],
    // The preview tool assigns a free port through PORT; a plain `pnpm dev` keeps Vite's default (5173).
    server: process.env.PORT ? { port: Number(process.env.PORT) } : undefined,
  }
})
