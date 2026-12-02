import { beforeEach, describe, expect, it, vi } from 'vitest'
import { downloadFile } from './download'
import { deleteData, getData, getPage, http, sendData } from './http'
import { parentsApi } from './parents.api'

vi.mock('./download', () => ({ downloadFile: vi.fn(async () => 'f.xlsx') }))
vi.mock('./http', () => ({
  http: { post: vi.fn(async () => ({ data: { data: { importId: 'i1' } } })) },
  getData: vi.fn(async () => ({})),
  getPage: vi.fn(async () => ({ items: [], meta: {} })),
  sendData: vi.fn(async () => ({})),
  deleteData: vi.fn(async () => ({ deleted: true })),
}))

beforeEach(() => vi.clearAllMocks())

describe('parentsApi', () => {
  it('maktab linklari: /parents va filtrlar', async () => {
    await parentsApi.list({ status: 'blocked', classId: 'c1', page: 2, limit: 20 })
    expect(getPage).toHaveBeenCalledWith('/parents', {
      status: 'blocked',
      classId: 'c1',
      page: 2,
      limit: 20,
    })
  })

  it("o'quvchi bo'yicha: ro'yxat va qo'shish", async () => {
    await parentsApi.forStudent('s1')
    expect(getData).toHaveBeenCalledWith('/parents/students/s1')
    await parentsApi.add('s1', { phone: '+998901234567', fullName: 'Ali', relation: 'father' })
    expect(sendData).toHaveBeenCalledWith('post', '/parents/students/s1', {
      phone: '+998901234567',
      fullName: 'Ali',
      relation: 'father',
    })
  })

  it('taklif kodi: bitta va sinf bo`yicha', async () => {
    await parentsApi.invite('s1')
    expect(sendData).toHaveBeenLastCalledWith('post', '/parents/students/s1/invite', {
      relation: undefined,
    })
    await parentsApi.inviteClass('c1', { skipLinked: true })
    expect(sendData).toHaveBeenLastCalledWith('post', '/parents/classes/c1/invites', {
      skipLinked: true,
    })
  })

  it("ulanishni o'zgartirish va o'chirish", async () => {
    await parentsApi.updateLink('l1', { status: 'blocked' })
    expect(sendData).toHaveBeenLastCalledWith('patch', '/parents/links/l1', { status: 'blocked' })
    await parentsApi.removeLink('l1')
    expect(deleteData).toHaveBeenCalledWith('/parents/links/l1')
  })

  it('telefon raqamlardan yaratish: preview va confirm (kutilgan son bilan)', async () => {
    await parentsApi.fromPhonePreview('c1')
    expect(sendData).toHaveBeenLastCalledWith('post', '/parents/from-phone/preview', {
      classId: 'c1',
    })
    await parentsApi.fromPhoneConfirm(12)
    expect(sendData).toHaveBeenLastCalledWith('post', '/parents/from-phone/confirm', {
      classId: undefined,
      expected: 12,
    })
  })
})

describe('parentsApi qamrov', () => {
  it("stats, statsStudents va Excel yo'llari", async () => {
    await parentsApi.stats()
    expect(getData).toHaveBeenCalledWith('/parents/stats')
    await parentsApi.statsStudents({ classId: 'c1', filter: 'no_parent', page: 2, limit: 20 })
    expect(getPage).toHaveBeenCalledWith('/parents/stats/students', {
      classId: 'c1',
      filter: 'no_parent',
      page: 2,
      limit: 20,
    })
  })
})

describe('parentsApi Excel import', () => {
  it('preview: multipart file; confirm; shablon va xatolar yuklash', async () => {
    const f = new File(['x'], 'p.xlsx')
    const res = await parentsApi.importPreview(f)
    expect(res).toEqual({ importId: 'i1' })
    const [url, form] = vi.mocked(http.post).mock.calls[0] as unknown as [string, FormData]
    expect(url).toBe('/parents/import/preview')
    expect(form.get('file')).toBeInstanceOf(File)
    await parentsApi.importConfirm('i1')
    expect(sendData).toHaveBeenLastCalledWith('post', '/parents/import/confirm', { importId: 'i1' })
    await parentsApi.importTemplate()
    expect(downloadFile).toHaveBeenLastCalledWith('/parents/import/template', expect.anything())
    await parentsApi.importErrors('i1')
    expect(downloadFile).toHaveBeenLastCalledWith('/parents/import/i1/errors', expect.anything())
  })
})
