/** When the AI service says it is busy or rate limited, every background review waits: one failed call pauses them all instead of each retrying on its own. */
let until = 0

export const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms))

/** Pauses background AI reviews for `ms` after a rate-limit or overload answer. */
export const pauseReviews = (ms: number) => {
  until = Math.max(until, Date.now() + ms)
}

/** Resolves once any pause is over. */
export async function waitForReviews() {
  for (let left = until - Date.now(); left > 0; left = until - Date.now()) await sleep(left)
}

/** The pause after an error: the daily limit ten minutes (nothing changes until it resets), a rate limit a minute, a busy service half of that, anything else a few seconds. */
export const pauseAfter = (err: unknown) => pauseReviews(err instanceof Error && err.message === 'daily_limit' ? 600000 : err instanceof Error && err.message === 'rate_limited' ? 60000 : err instanceof Error && err.message === 'busy' ? 30000 : 6000)
