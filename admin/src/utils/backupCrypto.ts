/**
 * Zaxira kalitini yaratish va shifrlangan zaxirani ochish (faqat brauzerda).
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

export async function sha256Hex(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer()
  const hash = await crypto.subtle.digest('SHA-256', buf)
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('')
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

export async function decryptBackup(parts: Blob[], identities: string[]): Promise<Blob> {
  const age = await loadAge()
  const d = new age.Decrypter()
  for (const id of identities) d.addIdentity(id)
  const input = blobStream(new Blob(parts))
  try {
    const out = await d.decrypt(input)
    return await new Response(out).blob()
  } catch {
    throw new BackupCryptoException('decryptFailed')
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
