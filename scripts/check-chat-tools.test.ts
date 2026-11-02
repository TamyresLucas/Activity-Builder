import { describe, expect, it } from 'vitest'
import { loadEnv } from 'vite'
import { handleChat } from '../api/chat'
import { braintrustFromEnv } from '../server/braintrust'
import { chatVars, systemInstructionFor, toolDeclarationsFor } from '../src/ai/tools'

/**
 * One real call of the chat assistant through Braintrust's model only (no Gemini, Groq or OpenRouter), with the chat's tools: it should answer with a tool call. It does nothing
 * unless CHECK_CHAT_TOOLS is set, and costs one call:
 *
 *   CHECK_CHAT_TOOLS=1 pnpm exec vitest run scripts/check-chat-tools.test.ts
 */
const env = { ...loadEnv('development', process.cwd(), ''), ...process.env } as Record<string, string | undefined>

describe.skipIf(!env.CHECK_CHAT_TOOLS)('the chat assistant answers with tool calls from Braintrust alone', () => {
  it('asks for a tool call', async () => {
    const config = braintrustFromEnv(env)
    expect(config, 'BRAINTRUST_API_KEY is not set').toBeTruthy()
    const method = 'ai-interview' as const
    const out = await handleChat(
      { contents: [{ role: 'user', parts: [{ text: 'Current study:\n(no questions yet)\n\nRequest: Add an open-ended question about delivery times.' }] }], systemInstruction: systemInstructionFor(method), functionDeclarations: toolDeclarationsFor(method), json: false, tier: 'writing', prompt: { slug: 'chat-assistant', vars: chatVars(method), suffix: '' } },
      undefined,
      undefined,
      config,
    )
    console.log('RESULT', out.status, out.body.provider, out.body.model, JSON.stringify(out.body.functionCalls), String(out.body.text ?? '').slice(0, 80))
    expect(out.status).toBe(200)
    expect(out.body.provider).toBe('braintrust')
    expect((out.body.functionCalls as unknown[]).length).toBeGreaterThan(0)
  }, 90_000)
})
