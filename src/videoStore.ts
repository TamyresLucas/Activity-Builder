/**
 * Uploaded videos, kept in this browser with their study (Tamy, 2026-12-22: "the ones created and saved in the browser have temporary videos too. So when
 * browser cache is cleaned, the study and the video go away"). A study lives in localStorage, which is far too small for a video, so the file goes in
 * IndexedDB under a key the stimulus carries (`Stimulus.local`). Nothing leaves the browser: Preview hands the file to the Respondent Experience tab
 * (respondentPreview.ts). Sample studies keep their hosted videos. A video no saved study refers to any more is removed (`keepOnly`).
 */
const DB = 'activity-builder-videos'
const STORE = 'videos'

let opening: Promise<IDBDatabase> | null = null
function open(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('No IndexedDB'))
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => {
      opening = null
      reject(req.error)
    }
  })
  return opening
}

function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const req = work(db.transaction(STORE, mode).objectStore(STORE))
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      }),
  )
}

/** Object URLs made this session, by key, so a video isn't read again or given two URLs. */
const urls = new Map<string, string>()

/** Keeps `file` under a new key; returns the key and an object URL to play it now. Rejects when the browser can't store it (no space, private mode). */
export async function saveVideo(file: Blob): Promise<{ key: string; url: string }> {
  const key = crypto.randomUUID()
  await run('readwrite', (s) => s.put(file, key))
  const url = URL.createObjectURL(file)
  urls.set(key, url)
  return { key, url }
}

/** The object URL made this session for `key`, if any (synchronous, for restoring a study as it loads). */
export const videoUrlNow = (key: string) => urls.get(key)

/** The stored file for `key`, or null when it is gone (browser data cleared). */
export async function loadVideo(key: string): Promise<Blob | null> {
  try {
    const file = await run<Blob | undefined>('readonly', (s) => s.get(key) as IDBRequest<Blob | undefined>)
    return file ?? null
  } catch {
    return null
  }
}

/** An object URL for the stored video, made once per session; null when the file is gone. */
export async function videoUrl(key: string): Promise<string | null> {
  const made = urls.get(key)
  if (made) return made
  const file = await loadVideo(key)
  if (!file) return null
  const url = URL.createObjectURL(file)
  urls.set(key, url)
  return url
}

/** Removes every stored video whose key isn't in `keys` (the ones saved studies refer to). */
export async function keepOnly(keys: Set<string>): Promise<void> {
  try {
    const all = await run<IDBValidKey[]>('readonly', (s) => s.getAllKeys())
    await Promise.all(all.filter((k) => typeof k === 'string' && !keys.has(k)).map((k) => run('readwrite', (s) => s.delete(k))))
  } catch {
    // Nothing stored, or no IndexedDB: nothing to clean.
  }
}
