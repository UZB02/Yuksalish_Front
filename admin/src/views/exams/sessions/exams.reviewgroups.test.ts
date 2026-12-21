import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import { defineComponent } from 'vue'
import uz from '@/locales/uz.json'
import { useAuthStore } from '@/stores/auth'
import type { User } from '@/api/types'

const api = {
  getSession: vi.fn(),
  composerBlockQuestions: vi.fn(),
  getQuestion: vi.fn(),
  blockGroups: vi.fn(),
  setBlockReady: vi.fn(),
}
vi.mock('@/api/exams.api', () => ({
  examsApi: new Proxy({}, { get: (_t, k) => api[k as keyof typeof api] }),
}))

import BlockReviewView from './BlockReviewView.vue'

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const mounted: { unmount: () => void }[] = []
afterEach(() => {
  while (mounted.length) mounted.pop()!.unmount()
  document.body.innerHTML = ''
  vi.clearAllMocks()
})

const EditorStub = defineComponent({
  props: { sessionId: String, blockId: String, groupId: String, readonly: Boolean },
  template: '<div data-x="1" :data-group="groupId" :data-readonly="readonly" />',
})

const grp = (id: string, name: string, content: 'bank' | 'file', memberKeys: string[]) => ({
  id,
  name,
  teacherId: null,
  teacherName: 'Ustoz',
  memberKeys,
  memberCount: memberKeys.length,
  questionCount: 1,
  mine: false,
  canEdit: true,
  content,
})
const blk = (over: Record<string, unknown> = {}) => ({
  id: 'b1',
  legacy: false,
  subjectId: 'm',
  subjectName: 'Matematika',
  title: 'Matematika',
  targetCount: 5,
  coefficient: 1,
  durationMin: 30,
  status: 'open',
  readyBy: null,
  count: 2,
  contributors: [],
  items: [],
  contribQuestions: [],
  content: 'bank',
  groupsEnabled: true,
  groupsEqual: false,
  groups: [grp('g1', 'A guruh', 'bank', ['k1']), grp('g2', 'B guruh', 'file', ['k2', 'k3'])],
  ...over,
})
const qrow = (id: string, groupId: string | null) => ({
  id,
  missing: false,
  type: 'single',
  difficulty: 2,
  points: 1,
  status: 'active',
  preview: id,
  hasMath: false,
  hasImage: false,
  authorName: 'U',
  source: 'composer',
  canRemove: true,
  groupId,
})
const question = (id: string) => ({
  id,
  type: 'single',
  difficulty: 2,
  points: 1,
  content: [{ type: 'text', text: `Savol ${id}` }],
  options: [{ id: 'a', content: [{ type: 'text', text: 'x' }] }],
  answer: { optionId: 'a' },
})
const view = () => ({
  groups: [grp('g1', 'A guruh', 'bank', ['k1']), grp('g2', 'B guruh', 'file', ['k2', 'k3'])],
  participants: [
    {
      key: 'k1',
      kind: 's',
      fullName: 'Ali Valiyev',
      className: '9-A',
      groupId: 'g1',
      groupName: 'A',
      started: false,
    },
    {
      key: 'k2',
      kind: 's',
      fullName: 'Vali Aliyev',
      className: '9-B',
      groupId: 'g2',
      groupName: 'B',
      started: false,
    },
    {
      key: 'k3',
      kind: 's',
      fullName: 'Hasan Husanov',
      className: null,
      groupId: 'g2',
      groupName: 'B',
      started: false,
    },
  ],
})

async function mountReview(b = blk(), status = 'draft', canEdit = true) {
  api.getSession.mockResolvedValue({
    id: 'e1',
    title: 'Imtihon',
    status,
    canEdit,
    participants: [],
    blocks: [b],
  })
  api.composerBlockQuestions.mockResolvedValue({
    questions: [qrow('q1', 'g1'), qrow('q2', 'g2'), qrow('q3', null)],
    rules: [],
  })
  api.getQuestion.mockImplementation(async (id: string) => question(id))
  api.blockGroups.mockResolvedValue(view())
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().setSession('t', {
    id: 'u1',
    role: 'school_admin',
    schoolId: 's1',
    permissions: ['exams.manage'],
  } as unknown as User)
  const empty = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/exams/sessions/:id/review/:blockId', name: 'cur', component: BlockReviewView },
      { path: '/exams/sessions/:id', name: 'exam-session', component: empty },
      { path: '/exams/blocks/:sessionId/:blockId', name: 'exam-my-block', component: empty },
      { path: '/exams/questions/:id/edit', name: 'exam-question-edit', component: empty },
    ],
  })
  await router.push('/exams/sessions/e1/review/b1')
  await router.isReady()
  const w = mount(
    { template: '<RouterView />' },
    {
      global: { plugins: [pinia, i18n, router], stubs: { FileTestEditor: EditorStub } },
      attachTo: document.body,
    },
  )
  mounted.push(w)
  await flushPromises()
  return w
}

describe('review: guruh chiplari', () => {
  it('birinchi guruh tanlangan; bank guruhida faqat o`z va umumiy savollar', async () => {
    const w = await mountReview()
    expect(w.get('[data-testid="review-group-g1"]').attributes('aria-selected')).toBe('true')
    expect(w.get('[data-testid="review-group-g2"]').attributes('aria-selected')).toBe('false')
    expect(w.findAll('[data-testid^="review-q-"]')).toHaveLength(2) // q1 + umumiy q3
    expect(w.text()).toContain('Savol q1')
    expect(w.text()).toContain('Savol q3')
    expect(w.text()).not.toContain('Savol q2')
    expect(w.find('[data-x="1"]').exists()).toBe(false)
  })

  it('fayl guruhi: FileTestEditor groupId bilan va faqat o`qish; tab nomi "Test fayli"', async () => {
    const w = await mountReview()
    await w.get('[data-testid="review-group-g2"]').trigger('click')
    const ed = w.get('[data-x="1"]')
    expect(ed.attributes('data-group')).toBe('g2')
    expect(ed.attributes('data-readonly')).toBe('true')
    expect(w.get('[data-testid="review-group-tab-content"]').text()).toBe('Test fayli')
    expect(w.find('[data-testid="review-list"]').exists()).toBe(false)
  })

  it('o`quvchilar tabi: guruh a`zolari', async () => {
    const w = await mountReview()
    await w.get('[data-testid="review-group-g2"]').trigger('click')
    await w.get('[data-testid="review-group-tab-students"]').trigger('click')
    const t = w.get('[data-testid="review-members"]').text()
    expect(t).toContain('Vali Aliyev')
    expect(t).toContain('Hasan Husanov')
    expect(t).not.toContain('Ali Valiyev')
    expect(w.find('[data-x="1"]').exists()).toBe(false)
  })

  it('qoralamada bank tahrir/olib tashlash tugmalari saqlanadi; yakunlangan imtihonda ham guruhlar ochiladi', async () => {
    const w = await mountReview()
    expect(w.find('[data-testid="review-edit-0"]').exists()).toBe(true)
    expect(w.find('[data-testid="review-remove-0"]').exists()).toBe(true)
    const w2 = await mountReview(blk(), 'finished', false)
    expect(w2.find('[data-testid="review-edit-0"]').exists()).toBe(false)
    await w2.get('[data-testid="review-group-g2"]').trigger('click')
    expect(w2.find('[data-x="1"]').exists()).toBe(true)
  })

  it('guruhsiz blok: chiplar yo`q, ro`yxat o`zgarmagan', async () => {
    const w = await mountReview(blk({ groupsEnabled: false, groups: [] }))
    expect(w.find('[data-testid="review-groups"]').exists()).toBe(false)
    expect(w.findAll('[data-testid^="review-q-"]')).toHaveLength(3)
  })

  it('guruhsiz fayl bloki: tahrirlanadigan FileTestEditor (readonly emas)', async () => {
    const w = await mountReview(blk({ groupsEnabled: false, groups: [], content: 'file' }))
    const ed = w.get('[data-x="1"]')
    expect(ed.attributes('data-readonly')).toBe('false')
    expect(ed.attributes('data-group')).toBeUndefined()
  })
})
