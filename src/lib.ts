import type { IntakeFile } from './ai/intake'
import type { ConsentForm, Stimulus } from './types'

export function timeAgo(iso: string, now = Date.now()): string {
  const mins = Math.floor((now - new Date(iso).getTime()) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours} hr ago`
  return `${Math.floor(hours / 24)} d ago`
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)}KB`
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`
}

export const DEFAULT_CAPTION = { image: 'Look at this image', video: 'Watch this video' } as const

const MAX_IMAGE_DATA_URL = 1_500_000
const MAX_IMAGE_SIDE = 1280

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

/** Shrinks a large image so the activity still fits in localStorage. Falls back to the original if it can't be decoded. */
async function shrinkImage(dataUrl: string): Promise<string> {
  if (dataUrl.length <= MAX_IMAGE_DATA_URL) return dataUrl
  try {
    const img = new Image()
    img.src = dataUrl
    await img.decode()
    const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.naturalWidth * scale)
    canvas.height = Math.round(img.naturalHeight * scale)
    canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.85)
  } catch {
    return dataUrl
  }
}

/**
 * Turns an uploaded file into a question stimulus. Images are kept as a (possibly resized) data URL so they survive a
 * reload; videos are too big for localStorage, so they play from an object URL that lasts for this session only.
 */
export async function readStimulus(file: File): Promise<Stimulus> {
  const base = { name: file.name, size: formatBytes(file.size) }
  if (file.type.startsWith('video/')) return { ...base, kind: 'video', url: URL.createObjectURL(file), caption: DEFAULT_CAPTION.video }
  return { ...base, kind: 'image', url: await shrinkImage(await readAsDataUrl(file)), caption: DEFAULT_CAPTION.image }
}

/** A consent form file: images get a thumbnail; other files (e.g. PDFs) are shown by name. */
export async function readConsentForm(file: File): Promise<ConsentForm> {
  if (!file.type.startsWith('image/')) return { name: file.name }
  return { name: file.name, url: await shrinkImage(await readAsDataUrl(file)) }
}

/** Reads what the AI can use of an attached file: text files as text, small PDFs as base64; anything else by name only. */
export async function readIntakeFile(file: File): Promise<IntakeFile> {
  const type = (file.name.split('.').pop() ?? 'file').toUpperCase()
  const base = { name: file.name, type }
  if (file.type.startsWith('text/') || /\.(txt|md|csv)$/i.test(file.name)) return { ...base, text: await file.text() }
  if (file.type === 'application/pdf' && file.size <= 120_000) {
    const data = (await readAsDataUrl(file)).split(',')[1] ?? ''
    return { ...base, inline: { mimeType: 'application/pdf', data } }
  }
  return base
}
