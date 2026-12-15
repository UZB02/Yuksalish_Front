import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { ApiError } from '@/api/errors'
import type { LeadImportRow, LeadImportStatus } from '@/api/leads.api'
import LeadsImportWizard from './LeadsImportWizard.vue'

const api = vi.hoisted(() => ({
  importPreview: vi.fn(),
  importCommit: vi.fn(),
  importTemplate: vi.fn(),
  importErrors: vi.fn(),
}))
vi.mock('@/api/leads.api', async (orig) => ({
  ...(await orig<typeof import('@/api/leads.api')>()),
  leadsApi: {
    importPreview: (...a: unknown[]) => api.importPreview(...a),
    importCommit: (...a: unknown[]) => api.importCommit(...a),
    importTemplate: (...a: unknown[]) => api.importTemplate(...a),
    importErrors: (...a: unknown[]) => api.importErrors(...a),
  },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const rowOf = (n: number, status: LeadImportStatus): LeadImportRow => ({
  row: n,
  status,
  errors: status === 'error' ? ["Telefon noto'g'ri"] : [],
  duplicateOfId: status === 'duplicate' ? 'x' : null,
  mapped: {
    childFullName: `Bola ${n}`,
    phone: '+998901234567',
    contactName: 'Ona',
    targetGrade: 1,
    source: 'call',
  },
})
const PREVIEW = {
  sessionId: 's1',
  fileName: 'l.xlsx',
  expiresAt: '',
  counts: { total: 5, new: 2, duplicate: 1, fileDuplicate: 1, error: 1 },
  rows: [
    rowOf(2, 'new'),
    rowOf(3, 'new'),
    rowOf(4, 'duplicate'),
    rowOf(5, 'fileDuplicate'),
    rowOf(6, 'error'),
  ],
}

function mountWizard() {
  return mount(LeadsImportWizard, {
    props: { open: true },
    global: {
      plugins: [i18n],
      stubs: { BaseModal: { template: '<div><slot /><slot name="footer" /></div>' } },
    },
  })
}
type W = ReturnType<typeof mountWizard>
const tid = (w: W, id: string) => w.find(`[data-testid="${id}"]`)
async function pick(w: W, file = new File(['x'], 'l.xlsx')) {
  const input = tid(w, 'li-file')
  Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
  await input.trigger('change')
}
async function toPreview(w: W) {
  api.importPreview.mockResolvedValueOnce(PREVIEW)
  await pick(w)
  await tid(w, 'li-check').trigger('click')
  await flushPromises()
}

beforeEach(() => Object.values(api).forEach((f) => f.mockReset()))

describe('LeadsImportWizard', () => {
  it('shablon yuklash va fayl tekshiruvi (faqat xlsx)', async () => {
    const w = mountWizard()
    await tid(w, 'li-template').trigger('click')
    expect(api.importTemplate).toHaveBeenCalledTimes(1)
    await pick(w, new File(['x'], 'l.csv'))
    expect(w.text()).toContain('.xlsx')
    expect(tid(w, 'li-check').attributes('disabled')).toBeDefined()
    expect(api.importPreview).not.toHaveBeenCalled()
  })

  it("preview: 4 holat sonlari, standart 'takrorlarni o'tkazish' yoqilgan, tasdiqlash soni faqat yangilar", async () => {
    const w = mountWizard()
    await toPreview(w)
    expect(tid(w, 'li-card-total').text()).toBe('5')
    expect(tid(w, 'li-card-new').text()).toBe('2')
    expect(tid(w, 'li-card-duplicate').text()).toBe('1')
    expect(tid(w, 'li-card-fileDuplicate').text()).toBe('1')
    expect(tid(w, 'li-card-error').text()).toBe('1')
    expect(tid(w, 'li-skip').find('button').attributes('aria-checked')).toBe('true')
    expect(tid(w, 'li-confirm').text()).toContain('2')
    expect(tid(w, 'li-errors-xlsx').exists()).toBe(true)
    // xato sababi ko'rinadi
    expect(w.text()).toContain("Telefon noto'g'ri")
  })

  it('filtr: faqat tanlangan holat qatorlari', async () => {
    const w = mountWizard()
    await toPreview(w)
    expect(w.findAll('tbody tr')).toHaveLength(5)
    await tid(w, 'li-filter-error').trigger('click')
    expect(w.findAll('tbody tr')).toHaveLength(1)
    await tid(w, 'li-filter-duplicate').trigger('click')
    expect(w.findAll('tbody tr')).toHaveLength(1)
    expect(w.text()).toContain('Bola 4')
  })

  it("kalit o'chirilsa takrorlar ham sanaladi va commit skipDuplicates=false bilan ketadi", async () => {
    const w = mountWizard()
    await toPreview(w)
    await tid(w, 'li-skip').find('button').trigger('click')
    expect(tid(w, 'li-confirm').text()).toContain('4')
    api.importCommit.mockResolvedValueOnce({
      created: 4,
      skipped: 1,
      counts: PREVIEW.counts,
      errors: 1,
    })
    await tid(w, 'li-confirm').trigger('click')
    await flushPromises()
    expect(api.importCommit).toHaveBeenCalledWith('s1', false)
  })

  it("commit (standart): skipDuplicates=true, natija va 'done'; xatolar fayli yuklanadi", async () => {
    const w = mountWizard()
    await toPreview(w)
    api.importCommit.mockResolvedValueOnce({
      created: 2,
      skipped: 3,
      counts: PREVIEW.counts,
      errors: 1,
    })
    await tid(w, 'li-confirm').trigger('click')
    await flushPromises()
    expect(api.importCommit).toHaveBeenCalledWith('s1', true)
    expect(tid(w, 'li-result-created').text()).toBe('2')
    expect(tid(w, 'li-result-skipped').text()).toBe('3')
    expect(tid(w, 'li-result-errors').text()).toBe('1')
    expect(w.emitted('done')).toHaveLength(1)
    await tid(w, 'li-result-errors-xlsx').trigger('click')
    expect(api.importErrors).toHaveBeenCalledWith('s1')
  })

  it('409 (sessiya ishlatilgan): tushunarli xabar, yuklash bosqichiga qaytadi', async () => {
    const w = mountWizard()
    await toPreview(w)
    api.importCommit.mockRejectedValueOnce(
      new ApiError('CONFLICT', 'Bu import allaqachon bajarilgan', 409),
    )
    await tid(w, 'li-confirm').trigger('click')
    await flushPromises()
    expect(tid(w, 'li-error').text()).toContain('allaqachon bajarilgan')
    expect(tid(w, 'li-upload').exists()).toBe(true)
    expect(w.emitted('done')).toBeUndefined()
  })

  it('404 (muddati o`tgan): qayta yuklash xabari', async () => {
    const w = mountWizard()
    await toPreview(w)
    api.importCommit.mockRejectedValueOnce(new ApiError('NOT_FOUND', 'x', 404))
    await tid(w, 'li-confirm').trigger('click')
    await flushPromises()
    expect(tid(w, 'li-error').text()).toContain('muddati tugadi')
    expect(tid(w, 'li-upload').exists()).toBe(true)
  })

  it('yaratiladigan qator yo`q bo`lsa tasdiqlash o`chiq', async () => {
    const w = mountWizard()
    api.importPreview.mockResolvedValueOnce({
      ...PREVIEW,
      counts: { total: 1, new: 0, duplicate: 1, fileDuplicate: 0, error: 0 },
      rows: [rowOf(2, 'duplicate')],
    })
    await pick(w)
    await tid(w, 'li-check').trigger('click')
    await flushPromises()
    expect(tid(w, 'li-confirm').attributes('disabled')).toBeDefined()
    expect(w.text()).toContain("Yaratiladigan qator yo'q")
  })
})
