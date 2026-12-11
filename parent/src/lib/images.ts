import { API_BASE } from './http'

/**
 * Serverdan kelgan rasm URL i `/api/v1/...` shaklida nisbiy (imzoli, 10 daqiqa).
 * API bazasi nisbiy bo'lsa URL o'zgarmaydi; mutlaq bo'lsa (alohida API domeni) shu domen
 * (origin) qo'shiladi. Boshqa domenga so'rov ketmasligi uchun faqat "/" bilan boshlanuvchi
 * yo'llar qabul qilinadi (mutlaq URL va "//host" rad etiladi: bo'sh qaytadi).
 */
export function resolveImageUrl(url: string | null | undefined, base: string = API_BASE): string {
  if (!url || !url.startsWith('/') || url.startsWith('//')) return ''
  if (/^https?:\/\//i.test(base)) {
    try {
      return new URL(base).origin + url
    } catch {
      return ''
    }
  }
  return url
}

/** Fayl nomi: e'lon-sarlavha-N.jpg (xavfsiz: harf/raqam/tire, <= 40 belgi) */
export function imageFileName(title: string, n: number, ext = 'jpg'): string {
  const slug = title
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '')
  return `${slug || 'elon'}-${n}.${ext}`
}

/** Blobni brauzer yuklab olish orqali saqlaydi (a[download]) */
export function saveBlob(blob: Blob, fileName: string): void {
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = fileName
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(href), 10_000)
}

/** Rasmni yuklab olib saqlaydi; xatoda (muddati o'tgan URL ham) Error tashlaydi */
export async function downloadImage(url: string, fileName: string): Promise<void> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  saveBlob(await res.blob(), fileName)
}
