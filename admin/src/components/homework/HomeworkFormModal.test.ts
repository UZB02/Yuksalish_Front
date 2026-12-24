import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import uz from '@/locales/uz.json'
import { ApiError } from '@/api/errors'
import { homeworkApi } from '@/api/homework.api'
import { journalApi, type JournalOptions } from '@/api/journal.api'
import { timetableApi } from '@/api/timetable.api'
import type { Homework } from '@/api/types'
import { __resetBodyLock } from '@/composables/useBodyLock'
import { todayTashkent } from '@/utils/scoring'
import { addDaysIso } from '@/utils/timetable'
import HomeworkFormModal from './HomeworkFormModal.vue'

vi.mock('@/api/homework.api', () => ({
  homeworkApi: {
    create: vi.fn(),
    update: vi.fn(),
    copy: vi.fn(),
    addAttachment: vi.fn(),
    removeAttachment: vi.fn(),
  },
}))
vi.mock('@/api/journal.api', () => ({ journalApi: { options: vi.fn() } }))
vi.mock('@/api/timetable.api', () => ({ timetableApi: { myWeek: vi.fn() } }))

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const today = todayTashkent()

const subject = (assigned: boolean) => [{ id: 's1', name: 'Matematika', assigned }]
const options = {
  classes: [
    { id: 'c1', name: '7-A', subjects: subject(true) },
    { id: 'c2', name: '7-B', subjects: subject(true) },
    { id: 'c3', name: '7-V', subjects: subject(false) },
  ],
} as unknown as JournalOptions

const hw = (over: Partial<Homework> = {}): Homework => ({
  id: 'h1',
  classId: 'c1',
  className: '7-A',
  subjectId: 's1',
  subjectName: 'Matematika',
  teacherId: 't1',
  teacherName: 'Karimov',
  lessonDate: today,
  dueDate: addDaysIso(today, 1),
  text: '214-mashq',
  attachments: [],
  createdAt: '2030-01-01T00:00:00Z',
  canEdit: true,
  canDelete: true,
  ...over,
})
const preset = { classId: 'c1', className: '7-A', subjectId: 's1', subjectName: 'Matematika' }

const mountModal = async (props: object = { preset }) => {
  const w = mount(HomeworkFormModal, {
    props: { open: true, ...props },
    global: { plugins: [i18n], stubs: { teleport: true } },
    attachTo: document.body,
  })
  await flushPromises()
  return w
}
const input = (w: Awaited<ReturnType<typeof mountModal>>, id: string) =>
  w.get(`[data-testid="${id}"] input, input[data-testid="${id}"]`)
const pick = async (w: Awaited<ReturnType<typeof mountModal>>, files: File[]) => {
  const el = w.get('[data-testid="homework-file-input"]').element as HTMLInputElement
  Object.defineProperty(el, 'files', { value: files, configurable: true })
  await w.get('[data-testid="homework-file-input"]').trigger('change')
}
const submit = async (w: Awaited<ReturnType<typeof mountModal>>) => {
  await w.get('[data-testid="homework-submit"]').trigger('click')
  await flushPromises()
}
const pdf = (name = 'a.pdf', size = 100) => {
  const f = new File(['x'], name, { type: 'application/pdf' })
  Object.defineProperty(f, 'size', { value: size })
  return f
}

beforeEach(() => {
  vi.clearAllMocks()
  document.body.innerHTML = ''
  __resetBodyLock()
  vi.mocked(journalApi.options).mockResolvedValue(options)
  vi.mocked(timetableApi.myWeek).mockResolvedValue({ days: [] } as never)
  vi.mocked(homeworkApi.create).mockResolvedValue(hw())
  vi.mocked(homeworkApi.addAttachment).mockResolvedValue(hw())
})

describe('HomeworkFormModal', () => {
  it("preset: sarlavha, ertaga standart muddat, nusxada faqat o'z sinflari", async () => {
    const w = await mountModal()
    expect(w.text()).toContain('Uy vazifasi · 7-A · Matematika')
    expect((input(w, 'homework-due-date').element as HTMLInputElement).value).toBe(
      addDaysIso(today, 1),
    )
    expect(w.find('[data-testid="homework-copy-c2"]').exists()).toBe(true)
    expect(w.find('[data-testid="homework-copy-c3"]').exists()).toBe(false)
  })

  it("matn bo'sh bo'lsa yuborilmaydi", async () => {
    const w = await mountModal()
    await submit(w)
    expect(w.text()).toContain('Vazifa matnini yozing')
    expect(homeworkApi.create).not.toHaveBeenCalled()
  })

  it('tartib: yaratish, fayllar ketma-ket, keyin nusxa', async () => {
    const order: string[] = []
    vi.mocked(homeworkApi.create).mockImplementation(async () => (order.push('create'), hw()))
    vi.mocked(homeworkApi.addAttachment).mockImplementation(async (_id, f) => {
      order.push(f.name)
      return hw()
    })
    vi.mocked(homeworkApi.copy).mockImplementation(async () => (order.push('copy'), { items: [] }))
    const w = await mountModal()
    await w.get('[data-testid="homework-text"]').setValue(' 214-mashq ')
    await pick(w, [pdf('1.pdf'), pdf('2.pdf')])
    await w.get('[data-testid="homework-copy-c2"] input').setValue(true)
    await submit(w)
    expect(order).toEqual(['create', '1.pdf', '2.pdf', 'copy'])
    expect(homeworkApi.create).toHaveBeenCalledWith({
      classId: 'c1',
      subjectId: 's1',
      lessonDate: today,
      dueDate: addDaysIso(today, 1),
      text: '214-mashq',
    })
    expect(homeworkApi.copy).toHaveBeenCalledWith('h1', ['c2'])
    expect(w.emitted('saved')).toHaveLength(1)
  })

  it('fayl yiqilsa qayta bosishda ikkinchi vazifa yaratilmaydi', async () => {
    vi.mocked(homeworkApi.addAttachment).mockRejectedValueOnce(
      new ApiError('VALIDATION_ERROR', 'Yomon fayl', 400),
    )
    vi.mocked(homeworkApi.create).mockResolvedValue(hw({ text: 'matn' }))
    const w = await mountModal()
    await w.get('[data-testid="homework-text"]').setValue('matn')
    await pick(w, [pdf()])
    await submit(w)
    expect(w.get('[data-testid="homework-error"]').text()).toContain('Vazifa saqlandi')
    await submit(w)
    expect(homeworkApi.create).toHaveBeenCalledTimes(1)
    expect(homeworkApi.addAttachment).toHaveBeenCalledTimes(2)
    expect(w.emitted('saved')).toHaveLength(1)
  })

  it('403: serverning aniq sababi', async () => {
    vi.mocked(homeworkApi.create).mockRejectedValueOnce(
      new ApiError('FORBIDDEN', "Uy vazifasi bo'limi maktabda yoqilmagan", 403),
    )
    const w = await mountModal()
    await w.get('[data-testid="homework-text"]').setValue('matn')
    await submit(w)
    expect(w.get('[data-testid="homework-error"]').text()).toContain('maktabda yoqilmagan')
  })

  it('fayl turi, hajmi va 3 ta chegarasi', async () => {
    const w = await mountModal()
    await pick(w, [new File(['x'], 'a.exe', { type: 'application/x-msdownload' })])
    expect(w.get('[data-testid="homework-file-error"]').text()).toContain('a.exe')
    await pick(w, [pdf('katta.pdf', 6 * 1024 * 1024)])
    expect(w.get('[data-testid="homework-file-error"]').text()).toContain('5 MB')
    await pick(w, [pdf('1.pdf'), pdf('2.pdf'), pdf('3.pdf'), pdf('4.pdf')])
    expect(w.findAll('[data-testid="homework-new-file"]')).toHaveLength(3)
    expect(w.find('[data-testid="homework-file-input"]').exists()).toBe(false)
  })

  it("tahrir: faqat o'zgargan matn va o'chirilgan fayl; nusxa yo'q", async () => {
    vi.mocked(homeworkApi.update).mockResolvedValue(hw({ text: 'yangi' }))
    vi.mocked(homeworkApi.removeAttachment).mockResolvedValue(hw())
    const att = { id: 'a1', kind: 'pdf' as const, name: 'eski.pdf', size: 10 }
    const w = await mountModal({ homework: hw({ attachments: [att] }) })
    expect(w.find('[data-testid="homework-copy"]').exists()).toBe(false)
    await w.get('[data-testid="homework-text"]').setValue('yangi')
    await w.get('[data-testid="homework-kept-file"] button').trigger('click')
    await submit(w)
    expect(homeworkApi.update).toHaveBeenCalledWith('h1', { text: 'yangi' })
    expect(homeworkApi.removeAttachment).toHaveBeenCalledWith('h1', 'a1')
    expect(homeworkApi.create).not.toHaveBeenCalled()
  })

  it("jadvalda keyingi dars bo'lsa tez tanlash tugmasi chiqadi", async () => {
    const date = addDaysIso(today, 3)
    vi.mocked(timetableApi.myWeek).mockResolvedValue({
      days: [{ lessons: [{ classId: 'c1', subjectId: 's1', date, cancelled: false }] }],
    } as never)
    const w = await mountModal()
    await w.get('[data-testid="homework-quick-next"]').trigger('click')
    expect((input(w, 'homework-due-date').element as HTMLInputElement).value).toBe(date)
  })
})
