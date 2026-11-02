import { describe, expect, it } from 'vitest'
import { fromOpenAiResponse, toOpenAiMessages, toOpenAiTools } from '../server/openrouter.ts'

describe('the request in OpenAI format', () => {
  it('writes the tools with lower-case schema types', () => {
    const tools = toOpenAiTools([{ name: 'add_question', description: 'Add one.', parameters: { type: 'OBJECT', properties: { text: { type: 'STRING' }, options: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['text'] } }] as never)
    expect(tools[0]).toEqual({ type: 'function', function: { name: 'add_question', description: 'Add one.', parameters: { type: 'object', properties: { text: { type: 'string' }, options: { type: 'array', items: { type: 'string' } } }, required: ['text'] } } })
  })

  it('turns the conversation into messages, pairing each function response with its call', () => {
    const messages = toOpenAiMessages('system text', [
      { role: 'user', parts: [{ text: 'Add a question' }] },
      { role: 'model', parts: [{ text: 'Sure.' }, { functionCall: { name: 'add_question', args: { text: 'Why?' } } }, { functionCall: { name: 'add_question', args: { text: 'How?' } } }] },
      { role: 'user', parts: [{ functionResponse: { name: 'add_question', response: { ok: 1 } } }, { functionResponse: { name: 'add_question', response: { ok: 2 } } }] },
      { role: 'user', parts: [{ text: 'Thanks' }] },
    ])!
    expect(messages.map((m) => m.role)).toEqual(['system', 'user', 'assistant', 'tool', 'tool', 'user'])
    const calls = messages[2].tool_calls!
    expect(calls.map((c) => [c.id, c.function.name, c.function.arguments])).toEqual([['call_0', 'add_question', '{"text":"Why?"}'], ['call_1', 'add_question', '{"text":"How?"}']])
    expect(messages.slice(3, 5).map((m) => [m.tool_call_id, m.content])).toEqual([['call_0', '{"ok":1}'], ['call_1', '{"ok":2}']])
  })

  it('sends an attached PDF or image with the message as a part, and gives up on any other file', () => {
    const pdf = toOpenAiMessages('s', [{ role: 'user', parts: [{ text: 'Read this' }, { inlineData: { mimeType: 'application/pdf', data: 'AAA' } }] }])!
    expect(pdf[1].content).toEqual([{ type: 'text', text: 'Read this' }, { type: 'file', file: { filename: 'attachment.pdf', file_data: 'data:application/pdf;base64,AAA' } }])
    const image = toOpenAiMessages('s', [{ role: 'user', parts: [{ inlineData: { mimeType: 'image/png', data: 'BBB' } }] }])!
    expect(image[1].content).toEqual([{ type: 'image_url', image_url: { url: 'data:image/png;base64,BBB' } }])
    expect(toOpenAiMessages('s', [{ role: 'user', parts: [{ inlineData: { mimeType: 'application/zip', data: 'AAA' } }] }])).toBeNull()
    expect(toOpenAiMessages('s', [{ role: 'user', parts: [{ fileData: { fileUri: 'gs://x/y.pdf' } }] }])).toBeNull()
  })
})

describe('the answer back in the app\'s format', () => {
  it('reads the text and the tool calls, and builds the model turn for the history', () => {
    const result = fromOpenAiResponse({ choices: [{ message: { content: 'Done.', tool_calls: [{ function: { name: 'add_question', arguments: '{"text":"Why?"}' } }] } }] })!
    expect(result.status).toBe(200)
    expect(result.body).toEqual({
      content: { role: 'model', parts: [{ text: 'Done.' }, { functionCall: { name: 'add_question', args: { text: 'Why?' } } }] },
      text: 'Done.',
      functionCalls: [{ name: 'add_question', args: { text: 'Why?' } }],
      provider: 'braintrust',
    })
    expect(fromOpenAiResponse({ choices: [{ message: { content: 'ok' } }] }, 'a:free')?.body.model).toBe('a:free')
  })

  it('drops the reasoning some models print first, and refuses an empty answer', () => {
    expect(fromOpenAiResponse({ choices: [{ message: { content: '<think>hmm\nlet me see</think>{"ok":true}' } }] })?.body.text).toBe('{"ok":true}')
    expect(fromOpenAiResponse({ choices: [{ message: { content: '  ' } }] })).toBeNull()
    expect(fromOpenAiResponse({})).toBeNull()
  })
})
