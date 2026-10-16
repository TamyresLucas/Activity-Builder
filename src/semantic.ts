/**
 * Meaning-based similarity of short texts, with a small sentence-embedding model (all-MiniLM-L6-v2, quantised: about 25 MB) that runs in the browser: no network call per text,
 * no quota, no key. It is a model, not an AI service: it only says how close two texts are in meaning. It is downloaded the first time it is needed (and kept by the
 * browser), so it is never part of the page's first load. It stands in for the AI's reading of repeated questions, overlapping options and scope when no model can answer.
 */

export type Embedder = (texts: string[]) => Promise<number[][] | null>

const MODEL = 'Xenova/all-MiniLM-L6-v2'

let extractor: Promise<(texts: string[], options: { pooling: 'mean'; normalize: boolean }) => Promise<{ tolist(): number[][] }>> | null = null

/** The unit vectors for the texts, or null when the model can't be loaded (offline, blocked, no memory): the checks then simply don't run. */
export const embedTexts: Embedder = async (texts) => {
  if (!texts.length) return []
  try {
    extractor ??= import('@huggingface/transformers').then(async ({ pipeline, env }) => {
      env.allowLocalModels = false
      return (await pipeline('feature-extraction', MODEL, { dtype: 'q8' })) as unknown as NonNullable<typeof extractor> extends Promise<infer T> ? T : never
    })
    const run = await extractor
    return (await run(texts, { pooling: 'mean', normalize: true })).tolist()
  } catch (err) {
    console.error(err)
    extractor = null
    return null
  }
}

/** How close two unit vectors are in meaning, from -1 to 1 (1 is the same meaning). */
export const cosine = (a: number[], b: number[]) => a.reduce((sum, x, i) => sum + x * b[i], 0)
