import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import uz from '@/locales/uz.json'
import { ApiError } from '@/api/errors'
import type { BlockGroup, BlockGroupsView, MyBlockDetail, User } from '@/api/types'
import { useAuthStore } from '@/stores/auth'
import { useConfirm } from '@/composables/useConfirm'
import { useToast } from '@/composables/useToast'

const api = {
  myBlock: vi.fn(),
  fileTest: vi.fn(),
  blockGroups: vi.fn(),
  setGroupContent: vi.fn(),
  setBlockContent: vi.fn(),
  listTopics: vi.fn(),
  markBlockReady: vi.fn(),
  myBlocksSummary: vi.fn(),
  myBlocks: vi.fn(),
}
vi.mock('@/api/exams.api', () => ({
  examsApi: new Proxy({}, { get: (_t, k) => api[k as keyof typeof api] }),
}))

import MyBlockView from './MyBlockView.vue'
import BlockGroupCards from '@/components/exams/groups/BlockGroupCards.vue'

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const mounted: { unmount: () => void }[] = []
afterEach(() => {
  while (mounted.length) mounted.pop()!.unmount()
  document.body.innerHTML = ''
})
beforeEach(() => {
  for (const f of Object.values(api)) f.mockReset()
  api.listTopics.mockResolvedValue([])
  api.myBlocksSummary.mockResolvedValue({ pending: 0, total: 0 })
  api.myBlocks.mockResolvedValue([])
  for (const t of [...useToast().toasts]) useToast().dismiss(t.id)
})

const grp = (over: Partial<BlockGroup> = {}): BlockGroup => ({
  id: 'g1',
  name: '1-guruh',
  teacherId: 'u1',
  teacherName: 'Aliyeva M.',
  memberKeys: [],
  memberCount: 2,
  questionCount: 10,
  mine: true,
  canEdit: true,
  content: 'bank',
  ownContent: null,
  ...over,
})

describe('BlockGroupCards: guruh usuli', () => {
  const mountCards = (groups: BlockGroup[], extra: Record<string, unknown> = {}) =>
    mount(BlockGroupCards, {
      props: {
        groups,
        selectedId: 'g1',
        equal: true,
        target: 10,
        canAdd: false,
        canSwitch: true,
        points: { g2: { points: 20, complete: true } },
        ...extra,
      },
      global: { plugins: [i18n] },
    })
  const two = () => [grp(), grp({ id: 'g2', name: '2-guruh', content: 'file', ownContent: 'file' })]

  it('har kartada Bank/Fayl belgisi; fayl guruhida ball, bank guruhida N/maqsad', () => {
    const w = mountCards(two())
    expect(w.get('[data-testid="group-method-g1"]').attributes('data-method')).toBe('bank')
    expect(w.get('[data-testid="group-method-g1"]').text()).toBe('Bank')
    expect(w.get('[data-testid="group-method-g2"]').attributes('data-method')).toBe('file')
    expect(w.get('[data-testid="group-method-g2"]').text()).toBe('Fayl')
    expect(w.get('[data-testid="group-card-g1"]').text()).toContain('10/10')
    expect(w.get('[data-testid="group-card-g2"]').text()).toContain('20 ball')
    expect(w.get('[data-testid="group-card-g2"]').text()).not.toContain('/10')
  })

  it('almashtirish tugmasi: faqat canSwitch va g.canEdit bo`lsa; bosilsa switch-content', async () => {
    const w = mountCards([grp(), grp({ id: 'g2', content: 'file', canEdit: false })])
    expect(w.find('[data-testid="group-switch-g2"]').exists()).toBe(false)
    await w.get('[data-testid="group-switch-g1"]').trigger('click')
    expect(w.emitted('switch-content')).toEqual([['g1']])
    expect(w.get('[data-testid="group-switch-g1"]').attributes('aria-label')).toContain('1-guruh')
    const w2 = mountCards(two(), { canSwitch: false })
    expect(w2.find('[data-testid="group-switch-g1"]').exists()).toBe(false)
  })

  it('content yo`q (eski server): points berilsa fayl rejimi', () => {
    const w = mountCards([grp({ content: undefined, ownContent: undefined, id: 'g2' })])
    expect(w.get('[data-testid="group-method-g2"]').attributes('data-method')).toBe('file')
  })
})

describe('MyBlockView: aralash guruh usullari', () => {
  const ROUTE = '/exams/blocks/:sessionId/:blockId'
  const detail = (content: 'bank' | 'file', over: Partial<MyBlockDetail['block']> = {}) =>
    ({
      role: 'composer',
      exam: { id: 'e1', title: 'DTM', contribDeadline: null },
      block: {
        id: 'b1',
        subjectId: 'eng',
        subjectName: 'Ingliz tili',
        title: 'Ingliz tili',
        targetCount: 10,
        count: 0,
        status: 'open',
        content,
        groupsEnabled: true,
        groupsEqual: true,
        canMarkReady: true,
        locked: false,
        lockReason: null,
        ...over,
      },
      questions: [],
      rules: [],
    }) as unknown as MyBlockDetail
  const gview = (groups: BlockGroup[], content: 'bank' | 'file' = 'bank') =>
    ({
      role: 'composer',
      exam: { id: 'e1', title: 'DTM', status: 'draft' },
      block: {
        id: 'b1',
        title: 'Ingliz tili',
        subjectId: 'eng',
        targetCount: 10,
        content,
        groupsEnabled: true,
        groupsEqual: true,
      },
      canConfigure: true,
      canAssign: true,
      locked: false,
      lockReason: null,
      groups,
      participants: [],
      ungrouped: 0,
      contributors: [],
    }) as BlockGroupsView
  const overview = (id: string, complete = true) => ({
    id,
    name: id,
    teacherId: null,
    mine: false,
    canEdit: true,
    delivery: 'screen',
    variants: [{ letter: 'A', kind: 'pdf', files: 1, questions: 5, points: 10 }],
    questions: 5,
    complete,
  })
  const EditorStub = {
    props: ['sessionId', 'blockId', 'groupId'],
    emits: ['changed', 'state'],
    setup(_p: unknown, { expose }: { expose: (x: object) => void }) {
      expose({ save: vi.fn(), dirty: false })
    },
    template: '<div data-testid="editor-stub" :data-gid="groupId" />',
  }
  async function mountBlock(
    blockContent: 'bank' | 'file',
    groups: BlockGroup[],
    summaries: unknown[] = groups.map((g) => overview(g.id)),
  ) {
    api.myBlock.mockResolvedValue(detail(blockContent))
    api.blockGroups.mockResolvedValue(gview(groups, blockContent))
    api.fileTest.mockResolvedValue({
      groupsEnabled: true,
      groups: summaries,
    })
    const pinia = createPinia()
    setActivePinia(pinia)
    useAuthStore().setSession('t', {
      id: 'u1',
      role: 'teacher',
      schoolId: 's1',
      permissions: [],
    } as unknown as User)
    const empty = { template: '<div />' }
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: ROUTE, name: 'cur', component: MyBlockView },
        { path: '/exams/tasks', name: 'exam-tasks', component: empty },
        { path: '/exams/sessions/:id', name: 'exam-session', component: empty },
      ],
    })
    await router.push('/exams/blocks/e1/b1')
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
  const mixed = () => [
    grp({ id: 'g1', name: '1-guruh', content: 'bank', ownContent: null }),
    grp({ id: 'g2', name: '2-guruh', content: 'file', ownContent: 'file', mine: false }),
  ]

  it('bank standart blokda: bank guruhida bank paneli, fayl guruhida fayl tahrirlagichi (groupId bilan)', async () => {
    const w = await mountBlock('bank', mixed())
    expect(api.fileTest).toHaveBeenCalledWith('e1', 'b1') // fayl guruhi bor: xulosa olinadi
    expect(w.find('[data-testid="editor-stub"]').exists()).toBe(false)
    expect(w.find('[data-testid="myblock-questions"]').exists()).toBe(true)
    await w.get('[data-testid="group-card-g2"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-testid="editor-stub"]').attributes('data-gid')).toBe('g2')
    expect(w.find('[data-testid="myblock-questions"]').exists()).toBe(false)
    await w.get('[data-testid="group-card-g1"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-testid="editor-stub"]').exists()).toBe(false)
  })

  it('fayl standart blokda bank guruhi bank paneli bilan ochiladi', async () => {
    const groups = [
      grp({ id: 'g1', content: 'file', ownContent: null }),
      grp({ id: 'g2', name: '2-guruh', content: 'bank', ownContent: 'bank', mine: false }),
    ]
    const w = await mountBlock('file', groups)
    expect(w.get('[data-testid="editor-stub"]').attributes('data-gid')).toBe('g1')
    await w.get('[data-testid="group-card-g2"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-testid="editor-stub"]').exists()).toBe(false)
    expect(w.find('[data-testid="myblock-questions"]').exists()).toBe(true)
  })

  it('yuqoridagi usul tugmasi faqat TANLANGAN guruhni almashtiradi (blok standarti emas); bo`sh guruh tasdiqsiz', async () => {
    api.setGroupContent.mockResolvedValue({})
    const groups = [
      grp({ id: 'g1', name: '1-guruh', content: 'file', ownContent: 'file' }),
      grp({ id: 'g2', name: '2-guruh', content: 'file', ownContent: null, questionCount: 0 }),
    ]
    const w = await mountBlock('file', groups, [
      overview('g1'),
      { ...overview('g2'), questions: 0, variants: [] },
    ])
    await w.get('[data-testid="group-card-g2"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-testid="myblock-mode"]').attributes('aria-label')).toBe('«2-guruh» usuli')
    expect(w.get('[data-testid="mode-file"]').attributes('aria-checked')).toBe('true')
    const loadsBefore = api.myBlock.mock.calls.length
    await w.get('[data-testid="mode-bank"]').trigger('click')
    await flushPromises()
    expect(useConfirm().state.open).toBe(false)
    expect(api.setBlockContent).not.toHaveBeenCalled()
    expect(api.setGroupContent).toHaveBeenCalledWith('my', 'e1', 'b1', 'g2', {
      content: 'bank',
      from: 'file',
    })
    // Jim yangilanadi: yuklanish holati yo'q, tanlangan guruh saqlanadi
    expect(api.myBlock.mock.calls.length).toBe(loadsBefore + 1)
    expect(w.get('[data-testid="myblock-mode"]').attributes('aria-label')).toBe('«2-guruh» usuli')
  })

  it('guruh usulini almashtirish: tasdiq (yashirin saqlanadi), from = samarali usul, keyin qayta yuklanadi', async () => {
    api.setGroupContent.mockResolvedValue({})
    const w = await mountBlock('bank', mixed())
    await w.get('[data-testid="group-switch-g1"]').trigger('click')
    await flushPromises()
    expect(useConfirm().state.open).toBe(true)
    expect(useConfirm().state.options.message).toContain('yashirin')
    useConfirm().settle(false)
    await flushPromises()
    expect(api.setGroupContent).not.toHaveBeenCalled()
    await w.get('[data-testid="group-switch-g1"]').trigger('click')
    await flushPromises()
    useConfirm().settle(true)
    await flushPromises()
    expect(api.setGroupContent).toHaveBeenCalledWith('my', 'e1', 'b1', 'g1', {
      content: 'file',
      from: 'bank',
    })
    expect(api.myBlock.mock.calls.length).toBeGreaterThanOrEqual(2)
    // fayl guruhi: bank ga qaytish, from = file
    await w.get('[data-testid="group-switch-g2"]').trigger('click')
    await flushPromises()
    useConfirm().settle(true)
    await flushPromises()
    expect(api.setGroupContent).toHaveBeenLastCalledWith('my', 'e1', 'b1', 'g2', {
      content: 'bank',
      from: 'file',
    })
  })

  it('409: xato ko`rsatiladi va sahifa qayta yuklanadi', async () => {
    api.setGroupContent.mockRejectedValue(
      new ApiError(
        'CONFLICT',
        'Guruh usuli boshqa foydalanuvchi tomonidan o‘zgartirilgan',
        409,
        [],
      ),
    )
    const w = await mountBlock('bank', mixed())
    const before = api.blockGroups.mock.calls.length
    await w.get('[data-testid="group-switch-g1"]').trigger('click')
    await flushPromises()
    useConfirm().settle(true)
    await flushPromises()
    expect(useToast().toasts.some((x) => x.kind === 'error')).toBe(true)
    expect(api.blockGroups.mock.calls.length).toBeGreaterThan(before)
  })

  it('ogohlantirish: faqat fayl guruhlari kalit to`liqligi/tenglikka tekshiriladi; bank guruhi ularga aralashmaydi', async () => {
    const w = await mountBlock('bank', mixed(), [
      overview('g1'),
      { ...overview('g2'), complete: false },
    ])
    await w.get('[data-testid="myblock-warnings-btn"]').trigger('click')
    const txt = w.get('[data-testid="myblock-checks"]').text()
    expect(txt).toContain('g2') // to'liq bo'lmagan fayl guruhi
    expect(txt).not.toContain('g1') // bank guruhi (g1) kalitga aloqasiz
  })
})
