import { afterEach, describe, expect, it, vi } from 'vitest'
import { createHash } from 'node:crypto'
import {
  BackupCryptoException,
  LARGE_FALLBACK_BYTES,
  concatStream,
  decryptBackup,
  decryptBackupToDisk,
  orderParts,
  outputKind,
  sha256Hex,
  sha256Stream,
  supportsStreamSave,
} from './backupCrypto'

const file = (name: string, data: BlobPart) => new File([data], name)
const nodeSha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex')

async function encrypt(plain: Uint8Array) {
  const age = await import('age-encryption')
  const id = await age.generateHybridIdentity()
  const e = new age.Encrypter()
  e.addRecipient(await age.identityToRecipient(id))
  return { id, enc: (await e.encrypt(plain)) as Uint8Array<ArrayBuffer> }
}

const plain = new Uint8Array(300_000).map((_, i) => (i * 7 + (i >> 8)) % 251)

/** showSaveFilePicker mock: yozilgan baytlarni yig'adi */
function mockPicker(opts: { gate?: Promise<void> } = {}) {
  const chunks: Uint8Array[] = []
  const abort = vi.fn()
  const close = vi.fn()
  const picker = vi.fn(async () => ({
    createWritable: async () =>
      new WritableStream<Uint8Array>({
        async write(c) {
          if (opts.gate) await opts.gate
          chunks.push(c)
        },
        close,
        abort,
      }),
  }))
  ;(window as unknown as { showSaveFilePicker: unknown }).showSaveFilePicker = picker
  return { picker, chunks, abort, close }
}
afterEach(() => {
  delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker
})

describe('sha256 inkremental', () => {
  it('malumot xesh bilan mos (bo\'sh, "abc", katta, qismlarga bo\'lingan)', async () => {
    expect(await sha256Hex(new Blob([]))).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    )
    expect(await sha256Hex(new Blob(['abc']))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    )
    expect(await sha256Hex(new Blob([plain]))).toBe(nodeSha(plain))
    const parts = [new Blob([plain.slice(0, 1000)]), new Blob([plain.slice(1000)])]
    expect(await sha256Stream(parts)).toBe(nodeSha(plain))
  })

  it("jarayon ko'rsatkichi oxirida jami hajmga teng", async () => {
    const seen: number[] = []
    await sha256Stream([new Blob([plain])], (n) => seen.push(n))
    expect(seen.length).toBeGreaterThan(0)
    expect(seen[seen.length - 1]).toBe(plain.length)
  })

  it('concatStream: qismlar berilgan tartibda', async () => {
    const out = await new Response(
      concatStream([new Blob(['a']), new Blob(['bc']), new Blob(['d'])]),
    ).text()
    expect(out).toBe('abcd')
  })
})

describe('nomlar va tartib', () => {
  it('yangi _F/_D/_M.tar.age va eski .archive.gz.age', () => {
    expect(orderParts([file('yuksalish_2026-12-20_0300_F.tar.age', '')]).outputName).toBe(
      'yuksalish_2026-12-20_0300_F.tar',
    )
    expect(orderParts([file('yuksalish_2026-12-20_0300_D.tar.age', '')]).outputName).toBe(
      'yuksalish_2026-12-20_0300_D.tar',
    )
    expect(orderParts([file('yuksalish_2026-12-03_1703.archive.gz.age', '')]).outputName).toBe(
      'yuksalish_2026-12-03_1703.archive.gz',
    )
  })
  it("qismlar tartibsiz kelsa ham 01..NN bo'yicha tartiblanadi (_F.tar.age.partNN)", () => {
    const b = 'y_F.tar.age'
    const r = orderParts([
      file(`${b}.part10`, ''),
      file(`${b}.part02`, ''),
      ...[1, 3, 4, 5, 6, 7, 8, 9].map((n) => file(`${b}.part${String(n).padStart(2, '0')}`, '')),
    ])
    expect(r.files.map((f) => f.name.slice(-2))).toEqual([
      '01',
      '02',
      '03',
      '04',
      '05',
      '06',
      '07',
      '08',
      '09',
      '10',
    ])
    expect(r.outputName).toBe('y_F.tar')
  })
  it('yetishmagan qism va aralash nomlar rad etiladi', () => {
    expect(() => orderParts([file('a.tar.age.part01', ''), file('a.tar.age.part03', '')])).toThrow(
      BackupCryptoException,
    )
    expect(() => orderParts([file('a.tar.age.part01', ''), file('b.tar.age.part02', '')])).toThrow()
  })
  it('chiqish turi', () => {
    expect(outputKind('x_F.tar')).toBe('full')
    expect(outputKind('x_D.tar')).toBe('diff')
    expect(outputKind('x_M.tar')).toBe('mongo')
    expect(outputKind('x.tar')).toBe('tar')
    expect(outputKind('x.archive.gz')).toBe('archive')
    expect(outputKind('x.bin')).toBe('other')
  })
  it('katta hajm chegarasi 500 MB', () => {
    expect(LARGE_FALLBACK_BYTES).toBe(500 * 1024 * 1024)
  })
})

describe('oqim bilan diskka yozish', () => {
  it('showSaveFilePicker bor: yozilgan baytlar age bilan ochilgan asl bilan teng; qismlar ketma-ket', async () => {
    const { id, enc } = await encrypt(plain)
    const m = mockPicker()
    expect(supportsStreamSave()).toBe(true)
    const parts = [
      new Blob([enc.slice(0, 700)]),
      new Blob([enc.slice(700, 90_000)]),
      new Blob([enc.slice(90_000)]),
    ]
    const progress: number[] = []
    const ok = await decryptBackupToDisk(parts, [id], 'y_F.tar', {
      onProgress: (n) => progress.push(n),
    })
    expect(ok).toBe(true)
    expect(m.picker).toHaveBeenCalledWith({ suggestedName: 'y_F.tar' })
    expect(m.close).toHaveBeenCalled()
    expect(m.abort).not.toHaveBeenCalled()
    const written = Buffer.concat(m.chunks)
    expect(written.equals(Buffer.from(plain))).toBe(true)
    expect(progress[progress.length - 1]).toBe(enc.length)
  })

  it("saqlash oynasi yopilsa: false, xato yo'q", async () => {
    const { id, enc } = await encrypt(plain)
    ;(window as unknown as { showSaveFilePicker: unknown }).showSaveFilePicker = vi.fn(async () => {
      throw new DOMException('x', 'AbortError')
    })
    expect(await decryptBackupToDisk([new Blob([enc])], [id], 'a.tar')).toBe(false)
  })

  it('notogri kalit: decryptFailed va yarim fayl abort()', async () => {
    const { enc } = await encrypt(plain)
    const other = await encrypt(plain)
    const m = mockPicker()
    await expect(decryptBackupToDisk([new Blob([enc])], [other.id], 'a.tar')).rejects.toMatchObject(
      {
        code: 'decryptFailed',
      },
    )
    expect(m.abort).toHaveBeenCalled()
  })

  it('bekor qilinsa: cancelled va writable.abort()', async () => {
    const { id, enc } = await encrypt(plain)
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    const m = mockPicker({ gate })
    const ctl = new AbortController()
    const p = decryptBackupToDisk([new Blob([enc])], [id], 'a.tar', { signal: ctl.signal })
    const assertion = expect(p).rejects.toMatchObject({ code: 'cancelled' })
    await new Promise((r) => setTimeout(r, 50))
    ctl.abort()
    release()
    await assertion
    expect(m.abort).toHaveBeenCalled()
    expect(m.close).not.toHaveBeenCalled()
  })
})

describe('Blob (fallback) usuli', () => {
  it("picker yo'q: Blob qaytaradi, asl bilan teng", async () => {
    expect(supportsStreamSave()).toBe(false)
    const { id, enc } = await encrypt(plain)
    const out = await decryptBackup(
      [new Blob([enc.slice(0, 5000)]), new Blob([enc.slice(5000)])],
      [id],
    )
    expect(Buffer.from(await out.arrayBuffer()).equals(Buffer.from(plain))).toBe(true)
  })
  it('bekor qilingan signal: cancelled', async () => {
    const { id, enc } = await encrypt(plain)
    const ctl = new AbortController()
    ctl.abort()
    await expect(
      decryptBackup([new Blob([enc])], [id], undefined, ctl.signal),
    ).rejects.toMatchObject({
      code: 'cancelled',
    })
  })
})
