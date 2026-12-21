import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { webcrypto } from 'node:crypto'
import uz from '@/locales/uz.json'
import type { BackupConfig } from '@/api/types'
import BackupKeyDialog from './BackupKeyDialog.vue'
import BackupDecryptDialog from './BackupDecryptDialog.vue'
import { orderParts, parseIdentities } from '@/utils/backupCrypto'

const api = vi.hoisted(() => ({ updateBackupConfig: vi.fn() }))
vi.mock('@/api/telegram.api', () => ({ telegramApi: api }))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }))
vi.mock('@/composables/useToast', () => ({ useToast: () => toast }))

// jsdom'da crypto.subtle yo'q: Node webcrypto
Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true })

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const q = <T extends Element>(s: string) => document.body.querySelector(s) as T | null

let downloads: { blob: Blob; name: string }[] = []
beforeEach(() => {
  vi.clearAllMocks()
  setActivePinia(createPinia())
  document.body.innerHTML = ''
  downloads = []
  URL.createObjectURL = vi.fn((b: Blob) => {
    downloads.push({ blob: b, name: '' })
    return 'blob:x'
  })
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    downloads[downloads.length - 1]!.name = this.download
  })
})

const wait = async (cond: () => boolean) => {
  for (let i = 0; i < 100 && !cond(); i++) {
    await new Promise((r) => setTimeout(r, 20))
    await flushPromises()
  }
}

async function openKey(hasKey = false) {
  const w = mount(BackupKeyDialog, {
    props: { open: true, hasKey },
    attachTo: document.body,
    global: { plugins: [i18n] },
  })
  await wait(() => !!q('[data-testid="backup-keygen-download"]'))
  return w
}
const checkbox = () => q<HTMLInputElement>('input[type="checkbox"]')!
const btn = (id: string) => q<HTMLButtonElement>(`[data-testid="${id}"]`)!

describe('Kalit yaratish', () => {
  it('age1pq1 kalit; checkbox bosilmaguncha PUT yoq; PUT faqat publicKey; fayl matni', async () => {
    const w = await openKey()
    expect(checkbox().disabled).toBe(true)
    expect(btn('backup-keygen-install').disabled).toBe(true)
    btn('backup-keygen-download').click()
    await flushPromises()
    const d = downloads[0]!
    expect(d.name).toMatch(/^yuksalish-zaxira-kalit-\d{4}-\d{2}-\d{2}\.txt$/)
    const text = await d.blob.text()
    const m = /^# created: .+\n# public key: (age1pq1\S+)\nAGE-SECRET-KEY-\S+\n$/.exec(text)
    expect(m).not.toBeNull()
    expect(api.updateBackupConfig).not.toHaveBeenCalled()
    expect(checkbox().disabled).toBe(false)
    expect(btn('backup-keygen-install').disabled).toBe(true)
    checkbox().click()
    await flushPromises()
    api.updateBackupConfig.mockResolvedValue({ publicKey: m![1] } as BackupConfig)
    btn('backup-keygen-install').click()
    await flushPromises()
    expect(api.updateBackupConfig).toHaveBeenCalledTimes(1)
    const arg = api.updateBackupConfig.mock.calls[0]![0]
    expect(Object.keys(arg)).toEqual(['publicKey'])
    expect(arg.publicKey).toBe(m![1])
    expect(JSON.stringify(api.updateBackupConfig.mock.calls)).not.toContain('AGE-SECRET-KEY')
    expect(toast.success).toHaveBeenCalled()
    expect(w.emitted('installed')).toHaveLength(1)
    w.unmount()
  })

  it('bekor qilsa PUT yoq; eski kalit ogohlantirishi', async () => {
    const w = await openKey(true)
    expect(q('[data-testid="backup-keygen-replace"]')?.textContent).toContain(
      uz.backupBot.keygen.replaceWarning,
    )
    btn('backup-keygen-cancel').click()
    await flushPromises()
    expect(api.updateBackupConfig).not.toHaveBeenCalled()
    expect(w.emitted('close')).toHaveLength(1)
    w.unmount()
  })
})

const file = (name: string, data: BlobPart) => new File([data], name)

async function setFiles(testid: string, files: File[]) {
  const input = q<HTMLInputElement>(`[data-testid="${testid}"]`)!
  Object.defineProperty(input, 'files', { value: files, configurable: true })
  input.dispatchEvent(new Event('change'))
  await flushPromises()
}

async function encrypt(plain: Uint8Array) {
  const age = await import('age-encryption')
  const id = await age.generateHybridIdentity()
  const e = new age.Encrypter()
  e.addRecipient(await age.identityToRecipient(id))
  return { id, enc: (await e.encrypt(plain)) as Uint8Array<ArrayBuffer> }
}

describe('Zaxirani ochish', () => {
  const plain = new Uint8Array(5000).map((_, i) => (i * 7) % 251)

  async function openDecrypt() {
    const w = mount(BackupDecryptDialog, {
      props: { open: true },
      attachTo: document.body,
      global: { plugins: [i18n] },
    })
    await flushPromises()
    return w
  }
  const run = async () => {
    btn('backup-decrypt-run').click()
    await wait(() => !!q('[data-testid="backup-decrypt-error"]') || downloads.length > 0)
  }

  it('3 qism, tartibsiz tanlangan: birlashtirib ochadi, nom va xesh', async () => {
    const { id, enc } = await encrypt(plain)
    const base = 'yuksalish_2026-12-03_1703.archive.gz.age'
    const w = await openDecrypt()
    await setFiles('backup-decrypt-files', [
      new File([enc.slice(200)], `${base}.part03`),
      new File([enc.slice(0, 100)], `${base}.part01`),
      new File([enc.slice(100, 200)], `${base}.part02`),
    ])
    await setFiles('backup-decrypt-key', [file('k.txt', `# public key: x\n${id}\n`)])
    const hash = Array.from(new Uint8Array(await webcrypto.subtle.digest('SHA-256', enc)), (x) =>
      x.toString(16).padStart(2, '0'),
    ).join('')
    await wait(() => !!q('[data-testid="backup-decrypt-sha"]'))
    expect(q('[data-testid="backup-decrypt-sha"]')!.textContent).toContain(hash)
    const exp = q<HTMLInputElement>('[data-testid="backup-decrypt-expected"]')!
    exp.value = hash.toUpperCase()
    exp.dispatchEvent(new Event('input'))
    await flushPromises()
    expect(q('[data-testid="backup-decrypt-sha-result"]')!.textContent).toContain(
      uz.backupBot.decrypt.shaMatch,
    )
    await run()
    expect(downloads[0]!.name).toBe('yuksalish_2026-12-03_1703.archive.gz')
    const out = new Uint8Array(await downloads[0]!.blob.arrayBuffer())
    expect(Buffer.from(out).equals(Buffer.from(plain))).toBe(true)
    expect(q('[data-testid="backup-decrypt-done"]')).not.toBeNull()
    w.unmount()
  })

  it('notogri kalit: tushunarli xato', async () => {
    const { enc } = await encrypt(plain)
    const other = await encrypt(plain)
    const w = await openDecrypt()
    await setFiles('backup-decrypt-files', [file('a.gz.age', enc)])
    await setFiles('backup-decrypt-key', [file('k.txt', other.id)])
    await run()
    expect(q('[data-testid="backup-decrypt-error"]')!.textContent).toContain(
      uz.backupBot.decrypt.errors.decryptFailed,
    )
    expect(downloads).toHaveLength(0)
    w.unmount()
  })

  it('yetishmagan qism: xato', async () => {
    const { id, enc } = await encrypt(plain)
    const w = await openDecrypt()
    await setFiles('backup-decrypt-files', [
      file('a.gz.age.part01', enc.slice(0, 50)),
      file('a.gz.age.part03', enc.slice(50)),
    ])
    await setFiles('backup-decrypt-key', [file('k.txt', id)])
    await run()
    expect(q('[data-testid="backup-decrypt-error"]')!.textContent).toContain('part02')
    expect(downloads).toHaveLength(0)
    w.unmount()
  })

  it('yordamchi tekshiruvlar', () => {
    expect(() => parseIdentities('# AGE-SECRET-KEY-1ABC\n')).toThrow()
    expect(parseIdentities('# x\r\nAGE-SECRET-KEY-1ABC\r\n')).toEqual(['AGE-SECRET-KEY-1ABC'])
    expect(() => orderParts([file('a.age.part01', ''), file('b.age.part02', '')])).toThrow()
    expect(orderParts([file('a.gz.age', '')]).outputName).toBe('a.gz')
  })

  it('Chromium: oqim bilan diskka yoziladi, Blob yuklash yoq; _F yoriqnomasi va .env ogohlantirishi', async () => {
    const { id, enc } = await encrypt(plain)
    const chunks: Uint8Array[] = []
    ;(window as unknown as { showSaveFilePicker: unknown }).showSaveFilePicker = vi.fn(
      async () => ({
        createWritable: async () =>
          new WritableStream<Uint8Array>({ write: (c) => void chunks.push(c) }),
      }),
    )
    const w = await openDecrypt()
    await setFiles('backup-decrypt-files', [file('yuksalish_2026-12-20_0300_F.tar.age', enc)])
    await setFiles('backup-decrypt-key', [file('k.txt', id)])
    expect(q('[data-testid="backup-decrypt-hint"]')!.textContent).toContain('tar -xf')
    expect(q('[data-testid="backup-decrypt-hint"]')!.textContent).toContain('MAXFIY')
    await wait(() => !!q('[data-testid="backup-decrypt-sha"]'))
    btn('backup-decrypt-run').click()
    await wait(() => !!q('[data-testid="backup-decrypt-done"]'))
    expect(downloads).toHaveLength(0)
    expect(Buffer.concat(chunks).equals(Buffer.from(plain))).toBe(true)
    expect(q('[data-testid="backup-decrypt-large"]')).toBeNull()
    delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker
    w.unmount()
  })

  it('_M: fayllar yoq yoriqnomasi; picker yoq + 500 MB dan katta: ogohlantirish', async () => {
    const w = await openDecrypt()
    const big = file('yuksalish_2026-12-20_0300_M.tar.age', 'x')
    Object.defineProperty(big, 'size', { value: 600 * 1024 * 1024 })
    await setFiles('backup-decrypt-files', [big])
    expect(q('[data-testid="backup-decrypt-hint"]')!.textContent).toContain(
      uz.backupBot.decrypt.hintMongo,
    )
    expect(q('[data-testid="backup-decrypt-large"]')!.textContent).toContain('age CLI')
    w.unmount()
  })

  it('kichik hajm, picker yoq: ogohlantirish yoq', async () => {
    const w = await openDecrypt()
    await setFiles('backup-decrypt-files', [file('a.archive.gz.age', 'x')])
    expect(q('[data-testid="backup-decrypt-large"]')).toBeNull()
    expect(q('[data-testid="backup-decrypt-hint"]')).toBeNull()
    w.unmount()
  })

  it('tarmoq chaqiruvi yoq', async () => {
    const { id, enc } = await encrypt(plain)
    const w = await openDecrypt()
    await setFiles('backup-decrypt-files', [file('a.gz.age', enc)])
    await setFiles('backup-decrypt-key', [file('k.txt', id)])
    await run()
    expect(api.updateBackupConfig).not.toHaveBeenCalled()
    w.unmount()
  })
})
