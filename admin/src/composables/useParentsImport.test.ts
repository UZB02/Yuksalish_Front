import { beforeEach, describe, expect, it, vi } from 'vitest'
import { parentsApi } from '@/api/parents.api'
import { ApiError } from '@/api/errors'
import type { ParentImportPreview, ParentImportRow, ParentImportStatus } from '@/api/types'
import { useParentsImport } from './useParentsImport'

vi.mock('@/api/parents.api', () => ({
  parentsApi: {
    importPreview: vi.fn(),
    importConfirm: vi.fn(),
    importTemplate: vi.fn(),
    importErrors: vi.fn(),
  },
}))

const xlsx = (name = 'p.xlsx', size = 1000) => ({ name, size }) as File

function row(n: number, status: ParentImportStatus, warnings: string[] = []): ParentImportRow {
  return {
    row: n,
    status,
    data: {
      studentCode: '',
      studentName: 'A',
      className: '7-A',
      parentName: 'P',
      phone: '',
      relation: 'father',
    },
    studentId: null,
    student: null,
    errors: status === 'error' ? ['xato'] : [],
    warnings,
  }
}

function makePreview(create: number, link: number, error: number, warn = 0): ParentImportPreview {
  const rows = [
    ...Array.from({ length: create }, (_, i) => row(i + 2, 'create', i < warn ? ['w'] : [])),
    ...Array.from({ length: link }, (_, i) => row(50 + i, 'link')),
    ...Array.from({ length: error }, (_, i) => row(100 + i, 'error')),
  ]
  return {
    importId: 'imp1',
    expiresAt: '2030-01-01T00:00:00Z',
    summary: {
      total: rows.length,
      create,
      link,
      exists: 0,
      error,
      newParents: create,
      warnings: warn,
    },
    rows,
  }
}

async function toPreview(p: ParentImportPreview) {
  vi.mocked(parentsApi.importPreview).mockResolvedValue(p)
  const w = useParentsImport()
  w.selectFile(xlsx())
  await w.upload()
  return w
}

describe('useParentsImport', () => {
  beforeEach(() => vi.clearAllMocks())

  it("noto'g'ri faylni rad etadi", () => {
    const w = useParentsImport()
    w.selectFile(xlsx('a.csv'))
    expect(w.file.value).toBeNull()
    expect(w.fileError.value).not.toBe('')
    w.selectFile(xlsx('big.xlsx', 6 * 1024 * 1024))
    expect(w.file.value).toBeNull()
  })

  it('preview: sanoqlar va filtr', async () => {
    const w = await toPreview(makePreview(2, 1, 1, 1))
    expect(w.step.value).toBe('preview')
    expect(w.filteredRows.value).toHaveLength(4)
    w.setFilter('error')
    expect(w.filteredRows.value.map((r) => r.status)).toEqual(['error'])
    w.setFilter('warning')
    expect(w.filteredRows.value).toHaveLength(1)
    expect(w.importableCount.value).toBe(3)
  })

  it("faqat xato qatorlar bo'lsa tasdiqlash o'chirilgan", async () => {
    const w = await toPreview(makePreview(0, 0, 3))
    expect(w.canConfirm.value).toBe(false)
    await w.confirm()
    expect(parentsApi.importConfirm).not.toHaveBeenCalled()
  })

  it("confirm natijani saqlaydi, ikki marta bosish bitta so'rov yuboradi", async () => {
    let done!: (v: unknown) => void
    vi.mocked(parentsApi.importConfirm).mockReturnValue(new Promise((r) => (done = r)) as never)
    const w = await toPreview(makePreview(2, 0, 0))
    const p1 = w.confirm()
    void w.confirm()
    expect(parentsApi.importConfirm).toHaveBeenCalledTimes(1)
    done({
      created: 2,
      linked: 0,
      newParents: 2,
      skipped: 0,
      failed: 0,
      changed: [{ row: 2, reason: 'x' }],
    })
    await p1
    expect(w.step.value).toBe('result')
    expect(w.result.value?.changed).toHaveLength(1)
  })

  it('404: upload qadamiga qaytadi; 409: xabar, preview qoladi', async () => {
    vi.mocked(parentsApi.importConfirm).mockRejectedValueOnce(new ApiError('NOT_FOUND', 'x', 404))
    const w = await toPreview(makePreview(1, 0, 0))
    await w.confirm()
    expect(w.step.value).toBe('upload')
    expect(w.preview.value).toBeNull()
    expect(w.error.value).toContain('Sessiya')

    vi.mocked(parentsApi.importConfirm).mockRejectedValueOnce(new ApiError('CONFLICT', 'x', 409))
    const w2 = await toPreview(makePreview(1, 0, 0))
    await w2.confirm()
    expect(w2.step.value).toBe('preview')
    expect(w2.error.value).toContain('allaqachon')
  })

  it('xatolar Excel va shablon chaqiruvi', async () => {
    const w = await toPreview(makePreview(1, 0, 1))
    await w.downloadErrors()
    expect(parentsApi.importErrors).toHaveBeenCalledWith('imp1')
    await w.downloadTemplate()
    expect(parentsApi.importTemplate).toHaveBeenCalled()
  })
})
