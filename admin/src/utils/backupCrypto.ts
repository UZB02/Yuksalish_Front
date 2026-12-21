/**
 * Zaxira kalitini yaratish va shifrlangan zaxirani ochish (oqim bilan; faqat brauzerda).
 * Yopiq kalit hech qayerga saqlanmaydi va serverga yuborilmaydi.
 * age-encryption faqat dinamik import qilinadi: asosiy bundle'ga kirmaydi.
 */

export type BackupCryptoError =
  | 'noFiles'
  | 'noKey'
  | 'badKeyFile'
  | 'mixedNames'
  | 'missingPart'
  | 'badPartName'
  | 'decryptFailed'
  | 'cancelled'

export class BackupCryptoException extends Error {
  constructor(
    public code: BackupCryptoError,
    public detail?: string,
  ) {
    super(code)
  }
}

const loadAge = () => import('age-encryption')

export interface GeneratedKey {
  recipient: string
  /** age-keygen formatidagi fayl matni */
  fileText: string
  fileName: string
}

const pad = (n: number) => String(n).padStart(2, '0')
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export async function generateBackupKey(now: Date = new Date()): Promise<GeneratedKey> {
  const age = await loadAge()
  const identity = await age.generateHybridIdentity()
  const recipient = await age.identityToRecipient(identity)
  return {
    recipient,
    fileText: `# created: ${now.toISOString().replace(/\.\d{3}Z$/, 'Z')}\n# public key: ${recipient}\n${identity}\n`,
    fileName: `yuksalish-zaxira-kalit-${isoDay(now)}.txt`,
  }
}

/** Kalit faylidan "AGE-SECRET-KEY-" bilan boshlanadigan (izoh bo'lmagan) qatorlar */
export function parseIdentities(text: string): string[] {
  const ids = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#') && l.startsWith('AGE-SECRET-KEY-'))
  if (!ids.length) throw new BackupCryptoException('badKeyFile')
  return ids
}

export interface OrderedParts {
  files: File[]
  /** Asl fayl nomi (.age / .partNN olib tashlangan) */
  outputName: string
}

/** Qismlarni partNN bo'yicha tartiblaydi; asos nomi bir xilligi va raqamlar uzluksizligini tekshiradi */
export function orderParts(files: File[]): OrderedParts {
  if (!files.length) throw new BackupCryptoException('noFiles')
  if (files.length === 1) {
    const f = files[0]!
    const m = /^(.*)\.age(?:\.part(\d+))?$/i.exec(f.name)
    if (!m) throw new BackupCryptoException('badPartName', f.name)
    if (m[2] !== undefined && Number(m[2]) !== 1) throw new BackupCryptoException('missingPart')
    return { files: [f], outputName: m[1]! }
  }
  const parsed = files.map((f) => {
    const m = /^(.*\.age)\.part(\d+)$/i.exec(f.name)
    if (!m) throw new BackupCryptoException('badPartName', f.name)
    return { f, base: m[1]!, n: Number(m[2]) }
  })
  if (new Set(parsed.map((p) => p.base)).size > 1) throw new BackupCryptoException('mixedNames')
  parsed.sort((a, b) => a.n - b.n)
  parsed.forEach((p, i) => {
    if (p.n !== i + 1) throw new BackupCryptoException('missingPart', pad(i + 1))
  })
  return { files: parsed.map((p) => p.f), outputName: parsed[0]!.base.replace(/\.age$/i, '') }
}

/** Bu hajmdan kattasi Blob (xotira) usulida ochilsa ogohlantiriladi */
export const LARGE_FALLBACK_BYTES = 500 * 1024 * 1024

export type ProgressFn = (doneBytes: number) => void

interface SavePickerWindow {
  showSaveFilePicker?: (opts?: {
    suggestedName?: string
  }) => Promise<{ createWritable: () => Promise<FileSystemWritableFileStream> }>
}

/** Chromium: diskka to'g'ridan-to'g'ri oqim bilan yozish mumkinmi */
export function supportsStreamSave(): boolean {
  return typeof (window as unknown as SavePickerWindow).showSaveFilePicker === 'function'
}

/** Chiqish fayli turi: yo'riqnoma tanlash uchun */
export type OutputKind = 'full' | 'diff' | 'mongo' | 'tar' | 'archive' | 'other'
export function outputKind(name: string): OutputKind {
  if (/_F\.tar$/i.test(name)) return 'full'
  if (/_D\.tar$/i.test(name)) return 'diff'
  if (/_M\.tar$/i.test(name)) return 'mongo'
  if (/\.tar$/i.test(name)) return 'tar'
  if (/\.archive\.gz$/i.test(name)) return 'archive'
  return 'other'
}

/** Blob.stream() bo'lmasa (eski muhit/jsdom) bayt oqimiga o'tkaziladi */
function blobStream(blob: Blob): ReadableStream<Uint8Array> {
  if (typeof blob.stream === 'function') return blob.stream() as ReadableStream<Uint8Array>
  return new ReadableStream<Uint8Array>({
    async start(c) {
      c.enqueue(new Uint8Array(await blob.arrayBuffer()))
      c.close()
    },
  })
}

/** Qismlarni ketma-ket bitta oqimga ulaydi; butun fayl xotiraga yuklanmaydi */
export function concatStream(
  parts: Blob[],
  onProgress?: ProgressFn,
  signal?: AbortSignal,
): ReadableStream<Uint8Array> {
  let idx = 0
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null
  let done = 0
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      for (;;) {
        if (signal?.aborted) {
          controller.error(new DOMException('Aborted', 'AbortError'))
          return
        }
        if (!reader) {
          if (idx >= parts.length) {
            controller.close()
            return
          }
          reader = blobStream(parts[idx++]!).getReader()
        }
        const r = await reader.read()
        if (r.done) {
          reader = null
          continue
        }
        done += r.value.byteLength
        onProgress?.(done)
        controller.enqueue(r.value)
        return
      }
    },
    cancel() {
      return reader?.cancel()
    },
  })
}

export async function sha256Stream(
  parts: Blob[],
  onProgress?: ProgressFn,
  signal?: AbortSignal,
): Promise<string> {
  const [{ sha256 }, { bytesToHex }] = await Promise.all([
    import('@noble/hashes/sha2.js'),
    import('@noble/hashes/utils.js'),
  ])
  const h = sha256.create()
  const reader = concatStream(parts, onProgress, signal).getReader()
  for (;;) {
    const r = await reader.read()
    if (r.done) break
    h.update(r.value)
  }
  return bytesToHex(h.digest())
}

/** Kichik Blob uchun qulay yordamchi (bo'laklab hisoblaydi) */
export const sha256Hex = (blob: Blob, onProgress?: ProgressFn) => sha256Stream([blob], onProgress)

async function openDecryptedStream(
  parts: Blob[],
  identities: string[],
  onProgress?: ProgressFn,
  signal?: AbortSignal,
): Promise<ReadableStream<Uint8Array>> {
  const age = await loadAge()
  const d = new age.Decrypter()
  for (const id of identities) d.addIdentity(id)
  try {
    return (await d.decrypt(concatStream(parts, onProgress, signal))) as ReadableStream<Uint8Array>
  } catch (e) {
    if (signal?.aborted) throw new BackupCryptoException('cancelled')
    throw e instanceof BackupCryptoException ? e : new BackupCryptoException('decryptFailed')
  }
}

/** Blob usuli (xotirada) — kichik hajm yoki Chromium bo'lmagan brauzer */
export async function decryptBackup(
  parts: Blob[],
  identities: string[],
  onProgress?: ProgressFn,
  signal?: AbortSignal,
): Promise<Blob> {
  const out = await openDecryptedStream(parts, identities, onProgress, signal)
  try {
    return await new Response(out).blob()
  } catch {
    throw new BackupCryptoException(signal?.aborted ? 'cancelled' : 'decryptFailed')
  }
}

/**
 * Oqim usuli (Chromium): shifrni ochib to'g'ridan-to'g'ri tanlangan faylga yozadi.
 * Xato yoki bekor qilishda yarim yozilgan fayl abort() bilan yopiladi.
 * Foydalanuvchi saqlash oynasini yopsa `false` qaytadi.
 */
export async function decryptBackupToDisk(
  parts: Blob[],
  identities: string[],
  suggestedName: string,
  opts: { onProgress?: ProgressFn; signal?: AbortSignal } = {},
): Promise<boolean> {
  const w = window as unknown as SavePickerWindow
  let handle
  try {
    handle = await w.showSaveFilePicker!({ suggestedName })
  } catch (e) {
    if ((e as DOMException)?.name === 'AbortError') return false
    throw e
  }
  const writable = await handle.createWritable()
  try {
    const out = await openDecryptedStream(parts, identities, opts.onProgress, opts.signal)
    await out.pipeTo(writable, { signal: opts.signal })
    return true
  } catch (e) {
    await writable.abort().catch(() => undefined)
    if (opts.signal?.aborted) throw new BackupCryptoException('cancelled')
    throw e instanceof BackupCryptoException ? e : new BackupCryptoException('decryptFailed')
  }
}

/** Blob'ni yuklab olish (a[download]); URL darhol bo'shatiladi */
export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
