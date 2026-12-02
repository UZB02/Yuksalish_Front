import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { parentsApi } from '@/api/parents.api'
import type { ParentImportRow, ParentImportStatus } from '@/api/types'
import ParentsImportWizard from './ParentsImportWizard.vue'

vi.mock('@/api/parents.api', () => ({
  parentsApi: {
    importPreview: vi.fn(),
    importConfirm: vi.fn(),
    importTemplate: vi.fn(),
    importErrors: vi.fn(),
  },
}))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const rowOf = (n: number, status: ParentImportStatus): ParentImportRow => ({
  row: n,
  status,
  data: {
    studentCode: '',
    studentName: 'Ali',
    className: '7-A',
    parentName: 'Vali',
    phone: '+998901234567',
    relation: 'father',
  },
  studentId: null,
  student: null,
  errors: status === 'error' ? ['xato'] : [],
  warnings: [],
})

describe('ParentsImportWizard', () => {
  beforeEach(() => vi.clearAllMocks())

  it("preview kartalari, tasdiqlash va natija; 'done' chiqadi", async () => {
    vi.mocked(parentsApi.importPreview).mockResolvedValue({
      importId: 'i1',
      expiresAt: '',
      rows: [rowOf(2, 'create'), rowOf(3, 'error')],
      summary: { total: 2, create: 1, link: 0, exists: 0, error: 1, newParents: 1, warnings: 0 },
    })
    vi.mocked(parentsApi.importConfirm).mockResolvedValue({
      created: 1,
      linked: 0,
      newParents: 1,
      skipped: 0,
      failed: 0,
      changed: [],
    })
    const w = mount(ParentsImportWizard, {
      props: { open: true },
      global: {
        plugins: [i18n],
        stubs: { BaseModal: { template: '<div><slot /><slot name="footer" /></div>' } },
      },
    })
    const input = w.find('[data-testid="pi-file"]')
    Object.defineProperty(input.element, 'files', {
      value: [new File(['x'], 'p.xlsx')],
      configurable: true,
    })
    await input.trigger('change')
    await w.find('[data-testid="pi-check"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-testid="pi-card-total"]').text()).toBe('2')
    expect(w.find('[data-testid="pi-card-error"]').text()).toBe('1')
    expect(w.find('[data-testid="pi-errors-xlsx"]').exists()).toBe(true)
    await w.find('[data-testid="pi-confirm"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-testid="pi-result-created"]').text()).toBe('1')
    expect(w.emitted('done')).toHaveLength(1)
  })
})
