import type { IntakeFile } from './ai/intake'
import { saveVideo } from './videoStore'
import type { Stimulus } from './types'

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

/** A video's default is the video lead-in template (`templateLeadIn` in src/ai/videoLeadIn.ts, Tamy 2026-12-22): in the interview the question follows the video. */
export const DEFAULT_CAPTION = { image: 'Look at this image', video: 'Watch this video, then answer the question that follows.' } as const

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
 * A smaller copy of an image that fits in `maxChars` as a data URL, for the respondent link (Tamy, 2026-12-18: "image still not
 * rendering"): the largest side and JPEG quality, tried from best to smallest, that fit. Undefined when even the smallest doesn't
 * fit or the image can't be decoded.
 */
export async function imageForLink(dataUrl: string, maxChars: number): Promise<string | undefined> {
  if (dataUrl.length <= maxChars) return dataUrl
  try {
    const img = new Image()
    img.src = dataUrl
    await img.decode()
    const canvas = document.createElement('canvas')
    for (const side of [1280, 1024, 800, 640, 480]) {
      const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight))
      canvas.width = Math.round(img.naturalWidth * scale)
      canvas.height = Math.round(img.naturalHeight * scale)
      const ctx = canvas.getContext('2d')
      if (!ctx) return undefined
      // A white backdrop: a transparent PNG would turn black as a JPEG.
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      for (const quality of [0.8, 0.65, 0.5]) {
        const out = canvas.toDataURL('image/jpeg', quality)
        if (out.length <= maxChars) return out
      }
    }
  } catch {
    // Can't be decoded: left out, as before.
  }
  return undefined
}

/**
 * Turns an uploaded file into a question stimulus. Images are kept as a (possibly resized) data URL so they survive a
 * reload; videos are too big for localStorage, so the file is kept in IndexedDB (src/videoStore.ts) and plays from an object URL.
 */
export async function readStimulus(file: File): Promise<Stimulus> {
  const base = { name: file.name, size: formatBytes(file.size) }
  if (file.type.startsWith('video/')) {
    // Kept in this browser with the study (videoStore.ts); when the browser can't store it, it plays for this session only.
    const kept = await saveVideo(file).catch(() => null)
    return { ...base, kind: 'video', url: kept?.url ?? URL.createObjectURL(file), ...(kept ? { local: kept.key } : {}), caption: DEFAULT_CAPTION.video }
  }
  // A GIF is kept as it is: redrawing it on a canvas would keep only its first frame.
  const data = await readAsDataUrl(file)
  return { ...base, kind: 'image', url: file.type === 'image/gif' ? data : await shrinkImage(data), caption: DEFAULT_CAPTION.image }
}

/** Biggest PDF sent to the AI: the request (base64) must stay under the server function's 4.5 MB body limit. */
const MAX_INLINE_PDF = 2_500_000
const MAX_PDF_PAGES = 40
/** Less text than this means a scanned PDF (images): only the AI can read it. */
const MIN_PDF_TEXT = 40

const xmlText = (xml: string) =>
  xml
    .replace(/<\/w:p>|<w:br\/>/g, '\n')
    .replace(/<w:tab\/>/g, '\t')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')

/** An answer cell of a grid: empty, or a box or circle to tick. */
const ANSWER_CELL = /^[\s☐□○◯◻▢❍⚪]*$/

/**
 * The text of a .docx's word/document.xml. A table that is a grid (its body rows have only a label and empty or tick-box cells) is kept as rows, one line each with its cells split by
 * tabs, so the import can split it into one question per row (Tamy, 2026-11-23). Any other table (a discussion guide laid out in a table) reads as before, a cell's paragraphs line by line.
 */
export function docxXmlText(xml: string): string {
  const withGrids = xml.replace(/<w:tbl>[\s\S]*?<\/w:tbl>/g, (table) => {
    const rows = (table.match(/<w:tr[ >][\s\S]*?<\/w:tr>/g) ?? []).map((row) => (row.match(/<w:tc[ >][\s\S]*?<\/w:tc>/g) ?? []).map((cell) => xmlText(cell).replace(/\s+/g, ' ').trim()))
    const [head, ...body] = rows
    const grid = !!head && head.length >= 3 && body.length >= 2 && body.every((cells) => cells.length === head.length && !!cells[0] && cells.slice(1).every((c) => ANSWER_CELL.test(c)))
    return grid ? `<w:p>${rows.map((cells) => cells.join('\t')).join('<w:br/>')}</w:p>` : table
  })
  return xmlText(withGrids)
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** The plain text of a .docx (a zip whose word/document.xml holds the paragraphs), or undefined when it can't be read. */
async function readDocxText(file: File): Promise<string | undefined> {
  try {
    const buf = new Uint8Array(await file.arrayBuffer())
    const view = new DataView(buf.buffer)
    let end = -1
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) {
      if (view.getUint32(i, true) === 0x06054b50) {
        end = i
        break
      }
    }
    if (end < 0) return undefined
    let at = view.getUint32(end + 16, true)
    for (let n = view.getUint16(end + 10, true); n > 0; n--) {
      if (view.getUint32(at, true) !== 0x02014b50) return undefined
      const method = view.getUint16(at + 10, true)
      const size = view.getUint32(at + 20, true)
      const nameLength = view.getUint16(at + 28, true)
      const extraLength = view.getUint16(at + 30, true)
      const commentLength = view.getUint16(at + 32, true)
      const local = view.getUint32(at + 42, true)
      if (new TextDecoder().decode(buf.subarray(at + 46, at + 46 + nameLength)) === 'word/document.xml') {
        const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true)
        const data = buf.subarray(start, start + size)
        const bytes = method === 0 ? data : new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())
        return docxXmlText(new TextDecoder().decode(bytes))
      }
      at += 46 + nameLength + extraLength + commentLength
    }
  } catch {
    // Falls through: the AI is told the file can't be read.
  }
  return undefined
}

/** The text of a PDF, read in the browser by PDF.js (loaded only when a PDF is attached): no AI is needed to read it. Undefined for a scanned PDF with no text or one that can't be opened. */
async function readPdfText(file: File): Promise<string | undefined> {
  try {
    const pdfjs = await import('pdfjs-dist')
    pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
    const pages: string[] = []
    for (let n = 1; n <= Math.min(doc.numPages, MAX_PDF_PAGES); n++) {
      const content = await (await doc.getPage(n)).getTextContent()
      pages.push(content.items.map((item) => ('str' in item ? `${item.str}${item.hasEOL ? '\n' : ' '}` : '')).join('').replace(/[ \t]+\n/g, '\n').replace(/[ \t]{2,}/g, ' '))
    }
    const text = pages.join('\n\n').replace(/\n{3,}/g, '\n\n').trim()
    return text.length >= MIN_PDF_TEXT ? text : undefined
  } catch {
    return undefined
  }
}

/** Reads what the AI (and the rules) can use of an attached file: text, Word (.docx) and PDF content (a PDF without text goes to the AI as it is); anything else by name only. */
export async function readIntakeFile(file: File): Promise<IntakeFile> {
  const type = (file.name.split('.').pop() ?? 'file').toUpperCase()
  const base = { name: file.name, type }
  if (file.type.startsWith('text/') || /\.(txt|md|csv)$/i.test(file.name)) return { ...base, text: await file.text() }
  if (/\.docx$/i.test(file.name)) {
    const text = await readDocxText(file)
    return text ? { ...base, text } : base
  }
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    const text = await readPdfText(file)
    if (text) return { ...base, text }
  }
  if (file.type === 'application/pdf' && file.size <= MAX_INLINE_PDF) {
    const data = (await readAsDataUrl(file)).split(',')[1] ?? ''
    return { ...base, inline: { mimeType: 'application/pdf', data } }
  }
  return base
}
