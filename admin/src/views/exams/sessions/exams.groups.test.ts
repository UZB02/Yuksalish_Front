import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import uz from '@/locales/uz.json'
import { ApiError } from '@/api/errors'
import type {
  BlockGroup,
  BlockGroupsView,
  ExamBlock,
  ExamBlockInput,
  ExamResultRow,
  ExamResultsResponse,
  MyBlockDetail,
  PasteQuestion,
  User,
} from '@/api/types'

const api = {
  myBlock: vi.fn(),
  fileTest: vi.fn(),
  blockGroups: vi.fn(),
  blockGroupsSettings: vi.fn(),
  updateBlockGroup: vi.fn(),
  createBlockGroup: vi.fn(),
  deleteBlockGroup: vi.fn(),
  assignBlockGroups: vi.fn(),
  suggestPreviousGroups: vi.fn(),
  listTopics: vi.fn(),
  markBlockReady: vi.fn(),
  blockPastePreview: vi.fn(),
  blockPasteCommit: vi.fn(),
  sessionResults: vi.fn(),
  resultDetail: vi.fn(),
  suggestTeachers: vi.fn(),
  classOptions: vi.fn(),
  addParticipants: vi.fn(),
}
vi.mock('@/api/exams.api', () => ({
  examsApi: new Proxy({}, { get: (_t, k) => api[k as keyof typeof api] }),
}))

import ExamResultsView from './ExamResultsView.vue'
import MyBlockView from './MyBlockView.vue'
import BlocksEditor from './BlocksEditor.vue'
import ParticipantsPanel from './ParticipantsPanel.vue'
import UngroupedAssign from '@/components/exams/groups/UngroupedAssign.vue'

const i18n = createI18n({ legacy: false, locale: 'uz', messages: { uz } })
const mounted: { unmount: () => void }[] = []
afterEach(() => {
  while (mounted.length) mounted.pop()!.unmount()
  document.body.innerHTML = ''
})
beforeEach(() => {
  for (const f of Object.values(api)) f.mockReset()
  api.listTopics.mockResolvedValue([])
})

async function mountRoute(comp: unknown, path: string, routePath: string, role = 'teacher') {
  const pinia = createPinia()
  setActivePinia(pinia)
  const { useAuthStore } = await import('@/stores/auth')
  useAuthStore().setSession('t', {
    id: 'u1',
    role,
    schoolId: 's1',
    permissions: [],
  } as unknown as User)
  const empty = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: routePath, name: 'cur', component: comp as never },
      { path: '/exams/tasks', name: 'exam-tasks', component: empty },
      { path: '/exams/sessions/:id', name: 'exam-session', component: empty },
      { path: '/exams/blocks/:sessionId/:blockId', name: 'exam-my-block', component: empty },
      { path: '/exams/questions/new', name: 'exam-question-create', component: empty },
      { path: '/exams/questions/import', name: 'exam-question-import', component: empty },
      { path: '/exams/sessions', name: 'exam-sessions', component: empty },
    ],
  })
  await router.push(path)
  await router.isReady()
  const w = mount(
    { template: '<RouterView />' },
    { global: { plugins: [pinia, i18n, router] }, attachTo: document.body },
  )
  mounted.push(w)
  await flushPromises()
  return { w, router }
}

// ---------- ma'lumotlar ----------
const grp = (over: Partial<BlockGroup> = {}): BlockGroup => ({
  id: 'g1',
  name: '1-guruh',
  teacherId: 'u1',
  teacherName: 'Aliyeva M.',
  memberKeys: ['p1', 'p2'],
  memberCount: 2,
  questionCount: 8,
  mine: true,
  canEdit: true,
  ...over,
})
const view = (over: Partial<BlockGroupsView> = {}): BlockGroupsView => ({
  role: 'contributor',
  exam: { id: 'e1', title: 'DTM sinov', status: 'draft' },
  block: {
    id: 'b1',
    title: 'Ingliz tili',
    subjectId: 'eng',
    targetCount: 10,
    content: 'bank',
    groupsEnabled: true,
    groupsEqual: true,
  },
  canConfigure: false,
  canAssign: true,
  locked: false,
  lockReason: null,
  groups: [
    grp(),
    grp({
      id: 'g2',
      name: '2-guruh',
      teacherId: 'u2',
      teacherName: "G'aniyeva D.",
      memberKeys: ['p3'],
      memberCount: 1,
      questionCount: 10,
      mine: false,
      canEdit: false,
    }),
  ],
  participants: [
    {
      key: 'p1',
      kind: 'student',
      fullName: 'Abdullayev Jasur',
      className: '7-A',
      groupId: 'g1',
      groupName: '1-guruh',
      started: false,
    },
    {
      key: 'p2',
      kind: 'student',
      fullName: 'Akbarova Madina',
      className: '7-A',
      groupId: 'g1',
      groupName: '1-guruh',
      started: true,
    },
    {
      key: 'p3',
      kind: 'student',
      fullName: 'Bakirov Sardor',
      className: '7-A',
      groupId: 'g2',
      groupName: '2-guruh',
      started: false,
    },
    {
      key: 'p4',
      kind: 'student',
      fullName: 'Valiyeva Nilufar',
      className: '7-A',
      groupId: null,
      groupName: null,
      started: false,
    },
  ],
  ungrouped: 1,
  contributors: [{ id: 'u1', fullName: 'Aliyeva M.' }],
  ...over,
})
const qrow = (id: string, groupId: string | null, over = {}) => ({
  id,
  missing: false,
  type: 'single' as const,
  difficulty: 2,
  points: 1,
  status: 'active',
  preview: `Savol ${id}`,
  hasMath: false,
  hasImage: false,
  authorName: 'Men',
  source: 'contributor' as const,
  addedByName: 'Men',
  canRemove: true,
  groupId,
  groupName: groupId,
  ...over,
})
const myBlock = (over: Partial<MyBlockDetail['block']> = {}): MyBlockDetail => ({
  role: 'contributor',
  exam: { id: 'e1', title: 'DTM sinov', contribDeadline: '2026-11-30T05:00:00.000Z' },
  block: {
    id: 'b1',
    subjectId: 'eng',
    subjectName: 'Ingliz tili',
    title: 'Ingliz tili',
    targetCount: 10,
    count: 0,
    status: 'open',
    groupsEnabled: true,
    groupsEqual: true,
    myGroupId: 'g1',
    canMarkReady: true,
    locked: false,
    lockReason: null,
    ...over,
  },
  questions: [qrow('q1', 'g1'), qrow('q2', 'g1'), qrow('q3', null), qrow('q9', 'g2')],
  rules: [],
})
const ROUTE = '/exams/blocks/:sessionId/:blockId'

describe('MyBlockView: guruhli blok', () => {
  it('guruh kartochkalari: nom, o`qituvchi, o`quvchilar, savollar N/maqsad, holat; o`z guruhi tanlangan', async () => {
    api.myBlock.mockResolvedValue(myBlock())
    api.blockGroups.mockResolvedValue(view())
    const { w } = await mountRoute(MyBlockView, '/exams/blocks/e1/b1', ROUTE)
    expect(api.blockGroups).toHaveBeenCalledWith('my', 'e1', 'b1')
    const c1 = w.get('[data-testid="group-card-g1"]')
    expect(c1.text()).toContain('1-guruh')
    expect(c1.text()).toContain('Aliyeva M.')
    expect(c1.text()).toContain("2 o'quvchi")
    expect(c1.get('[data-testid="group-questions"]').text()).toContain('8/10')
    expect(c1.text()).toContain("Yig'ilmoqda")
    expect(c1.attributes('aria-pressed')).toBe('true')
    const c2 = w.get('[data-testid="group-card-g2"]')
    expect(c2.get('[data-testid="group-questions"]').text()).toContain('10/10')
    expect(c2.text()).toContain('Yetarli')
    expect(c2.attributes('aria-pressed')).toBe('false')
    // o'qituvchining o'z guruhi bor: "Guruh qo'shish" yo'q; boshqaning guruhini tahrirlash tugmasi yo'q
    expect(w.find('[data-testid="group-add"]').exists()).toBe(false)
    expect(w.find('[data-testid="group-edit-g1"]').exists()).toBe(true)
    expect(w.find('[data-testid="group-edit-g2"]').exists()).toBe(false)
  })

  it('savollar tanlangan guruh bo`yicha (umumiylar ham); boshqa guruhni tanlasa qo`shish usullari yashirin', async () => {
    api.myBlock.mockResolvedValue(myBlock())
    api.blockGroups.mockResolvedValue(view())
    const { w } = await mountRoute(MyBlockView, '/exams/blocks/e1/b1', ROUTE)
    expect(w.findAll('[data-testid^="myblock-q-"]')).toHaveLength(3) // q1,q2 + umumiy q3
    expect(w.get('[data-testid="myblock-progress"]').text()).toBe('8/10')
    expect(w.find('[data-testid="myblock-actions"]').exists()).toBe(true)
    await w.get('[data-testid="group-card-g2"]').trigger('click')
    expect(w.findAll('[data-testid^="myblock-q-"]')).toHaveLength(2) // q9 + umumiy q3
    expect(w.find('[data-testid="myblock-actions"]').exists()).toBe(false)
    expect(w.find('[data-testid="group-others-note"]').exists()).toBe(true)
  })

  it('teng bo`lmasa: "N/maqsad" o`rniga faqat N va foiz haqida ogohlantirish', async () => {
    api.myBlock.mockResolvedValue(myBlock({ groupsEqual: false }))
    api.blockGroups.mockResolvedValue(view({ block: { ...view().block, groupsEqual: false } }))
    const { w } = await mountRoute(MyBlockView, '/exams/blocks/e1/b1', ROUTE)
    expect(w.get('[data-testid="group-card-g1"] [data-testid="group-questions"]').text()).toContain(
      '8 savol',
    )
    expect(w.get('[data-testid="myblock-progress"]').text()).toBe('8')
    expect(w.find('[data-testid="groups-free-warning"]').exists()).toBe(true)
  })

  it('yangi savol va import tanlangan groupId bilan ochiladi', async () => {
    api.myBlock.mockResolvedValue(myBlock())
    api.blockGroups.mockResolvedValue(view())
    const { w, router } = await mountRoute(MyBlockView, '/exams/blocks/e1/b1', ROUTE)
    await w.get('[data-testid="tab-single"]').trigger('click')
    await w.get('[data-testid="myblock-write"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toMatchObject({
      blockSession: 'e1',
      block: 'b1',
      groupId: 'g1',
    })
  })

  it('matnni joylash: blockPasteCommit tanlangan groupId ni yuboradi', async () => {
    const item = {
      idx: 1,
      number: 1,
      line: 1,
      content: [{ type: 'text', text: 'S' }],
      options: [
        { id: 'A', content: [{ type: 'text', text: 'a' }] },
        { id: 'B', content: [{ type: 'text', text: 'b' }] },
      ],
      correct: ['A'],
      type: 'single',
      warnings: [],
      pickable: false,
    } as unknown as PasteQuestion
    api.myBlock.mockResolvedValue(myBlock())
    api.blockGroups.mockResolvedValue(view())
    api.blockPastePreview.mockResolvedValue({
      stats: { total: 1, ok: 1, problems: 0 },
      items: [item],
      ignored: [],
      limits: { maxQuestions: 200, maxBytes: 70000 },
    })
    api.blockPasteCommit.mockResolvedValue({
      created: 1,
      ids: ['n1'],
      skipped: [],
      failed: [],
      excluded: 0,
      total: 1,
    })
    const { w } = await mountRoute(MyBlockView, '/exams/blocks/e1/b1', ROUTE)
    await w.get('[data-testid="paste-text"]').setValue('1. S')
    await new Promise((r) => setTimeout(r, 650))
    await flushPromises()
    await w.get('[data-testid="paste-commit"]').trigger('click')
    await flushPromises()
    expect(api.blockPasteCommit).toHaveBeenCalledWith(
      'e1',
      'b1',
      expect.objectContaining({ groupId: 'g1' }),
    )
  })

  it('guruh tarkibi: ro`yxat, boshqa guruhdagi kulrang va o`qituvchi uchun o`chiq, boshlagan qulflangan, guruhsiz ogohlantirishi; saqlash', async () => {
    api.myBlock.mockResolvedValue(myBlock())
    api.blockGroups.mockResolvedValue(view())
    api.updateBlockGroup.mockResolvedValue(view({ ungrouped: 0 }))
    const { w } = await mountRoute(MyBlockView, '/exams/blocks/e1/b1', ROUTE)
    await w.get('[data-testid="groups-tab-m"]').trigger('click')
    expect(w.find('[data-testid="myblock-members"]').exists()).toBe(true)
    expect(w.get('[data-testid="group-ungrouped-warning"]').text()).toContain("1 o'quvchi guruhsiz")
    const box = (k: string) =>
      w.get(`[data-testid="group-person-${k}"] input[type="checkbox"]`).element as HTMLInputElement
    expect(box('p1').checked).toBe(true)
    expect(box('p2').disabled).toBe(true) // boshlagan
    expect(box('p3').disabled).toBe(true) // boshqa guruh, o'qituvchi ola olmaydi
    expect(w.get('[data-testid="group-person-p3"]').text()).toContain('2-guruh')
    expect(box('p4').disabled).toBe(false)
    expect(w.get('[data-testid="group-person-p4"]').text()).toContain('guruhsiz')
    expect(w.get('[data-testid="group-members-save"]').attributes('disabled')).toBeDefined()
    await w.get('[data-testid="group-person-p4"] input').setValue(true)
    await w.get('[data-testid="group-members-save"]').trigger('click')
    await flushPromises()
    expect(api.updateBlockGroup).toHaveBeenCalledWith('my', 'e1', 'b1', 'g1', {
      memberKeys: expect.arrayContaining(['p1', 'p2', 'p4']),
    })
  })

  it('"Oldingi imtihondan olish": taklif ko`rsatiladi, tasdiqlangach yoziladi', async () => {
    api.myBlock.mockResolvedValue(myBlock())
    api.blockGroups.mockResolvedValue(view())
    api.suggestPreviousGroups.mockResolvedValue({
      source: {
        sessionId: 'old',
        title: 'Eski imtihon',
        blockId: 'ob',
        scheduledStart: '2026-09-01',
      },
      groups: [
        {
          name: '1-guruh',
          teacherId: 'u1',
          teacherAvailable: true,
          matched: [
            { key: 'p4', fullName: 'Valiyeva Nilufar', className: '7-A', currentGroupId: null },
            { key: 'p3', fullName: 'Bakirov Sardor', className: '7-A', currentGroupId: 'g2' },
          ],
          missing: [{ fullName: 'Ketgan', className: '6-A' }],
        },
      ],
    })
    api.updateBlockGroup.mockResolvedValue(view())
    const { w } = await mountRoute(MyBlockView, '/exams/blocks/e1/b1', ROUTE)
    await w.get('[data-testid="groups-tab-m"]').trigger('click')
    await w.get('[data-testid="group-suggest"]').trigger('click')
    await flushPromises()
    expect(api.updateBlockGroup).not.toHaveBeenCalled() // taklif: hech narsa yozilmaydi
    const row = document.body.querySelector('[data-testid="suggest-row-0"]')!
    expect(row.textContent).toContain("1 o'quvchi topildi, 1 tasi bu imtihonda yo'q")
    expect(row.textContent).toContain('1 tasi boshqa guruhda')
    ;(document.body.querySelector('[data-testid="suggest-apply"]') as HTMLElement).click()
    await flushPromises()
    expect(api.updateBlockGroup).toHaveBeenCalledWith('my', 'e1', 'b1', 'g1', {
      memberKeys: ['p1', 'p2', 'p4'],
    })
  })

  it('tuzuvchi: guruh yaratadi (o`qituvchi tanlab), teng kalit ko`rinadi', async () => {
    api.myBlock.mockResolvedValue({ ...myBlock({ myGroupId: null }), role: 'composer' })
    api.blockGroups.mockResolvedValue(view({ role: 'composer', canConfigure: true, groups: [] }))
    api.createBlockGroup.mockResolvedValue({ ...view({ role: 'composer' }), id: 'g1' })
    const { w } = await mountRoute(MyBlockView, '/exams/blocks/e1/b1', ROUTE, 'school_admin')
    expect(w.find('[data-testid="groups-equal-switch"]').exists()).toBe(true)
    expect(w.find('[data-testid="groups-empty"]').exists()).toBe(true)
    await w.get('[data-testid="group-add"]').trigger('click')
    await flushPromises()
    const input = document.body.querySelector('[data-testid="group-name"]') as HTMLInputElement
    input.value = 'A guruhi'
    input.dispatchEvent(new Event('input'))
    await flushPromises()
    ;(document.body.querySelector('[data-testid="group-save"]') as HTMLElement).click()
    await flushPromises()
    expect(api.createBlockGroup).toHaveBeenCalledWith('my', 'e1', 'b1', {
      name: 'A guruhi',
      teacherId: null,
    })
  })

  it('guruhsiz blok: sahifa hozirgidek (guruh so`rovi ham, kartochkalar ham yo`q)', async () => {
    api.myBlock.mockResolvedValue(myBlock({ groupsEnabled: false }))
    const { w } = await mountRoute(MyBlockView, '/exams/blocks/e1/b1', ROUTE)
    expect(api.blockGroups).not.toHaveBeenCalled()
    expect(w.find('[data-testid="myblock-groups"]').exists()).toBe(false)
    expect(w.find('[data-testid="myblock-actions"]').exists()).toBe(true)
  })
})

describe('BlocksEditor: guruhlarga bo`lish sozlamasi', () => {
  const input = (over: Partial<ExamBlockInput> = {}): ExamBlockInput => ({
    subjectId: 'eng',
    title: '',
    targetCount: 10,
    coefficient: 1,
    durationMin: 30,
    contributorIds: [],
    items: [],
    ...over,
  })
  const server = (over: Partial<ExamBlock> = {}): ExamBlock =>
    ({
      id: 'b1',
      legacy: false,
      subjectId: 'eng',
      subjectName: 'Ingliz tili',
      title: 'Ingliz tili',
      targetCount: 10,
      coefficient: 1,
      durationMin: 30,
      status: 'open',
      count: 0,
      content: 'bank',
      contributors: [],
      items: [],
      contribQuestions: [],
      groupsEnabled: true,
      groupsEqual: true,
      ...over,
    }) as ExamBlock
  const mountEditor = (modelValue: ExamBlockInput[], serverBlocks?: ExamBlock[]) => {
    const w = mount(BlocksEditor, {
      props: {
        modelValue,
        subjects: [{ id: 'eng', name: 'Ingliz tili' }],
        meta: null,
        scoringMode: 'points',
        timingMode: 'common',
        simple: true,
        sessionId: serverBlocks ? 'e1' : null,
        serverBlocks,
      },
      global: { plugins: [createPinia(), i18n] },
      attachTo: document.body,
    })
    mounted.push(w)
    return w
  }

  it('yangi blokda kalit faqat forma qiymatini o`zgartiradi; teng emas bo`lsa ogohlantirish', async () => {
    const w = mountEditor([input({ groupsEnabled: true, groupsEqual: false })])
    expect(w.find('[data-testid="block-groups-equal-0"]').exists()).toBe(true)
    expect(w.find('[data-testid="block-groups-warn-0"]').exists()).toBe(true)
    await w.get('[data-testid="block-groups-enabled-0"] button').trigger('click')
    expect(api.blockGroupsSettings).not.toHaveBeenCalled()
    const ev = w.emitted('update:modelValue')!.at(-1)![0] as ExamBlockInput[]
    expect(ev[0]!.groupsEnabled).toBe(false)
  })

  it('kalit o`chiq bo`lsa teng kaliti ko`rinmaydi', () => {
    const w = mountEditor([input()])
    expect(w.find('[data-testid="block-groups-enabled-0"]').exists()).toBe(true)
    expect(w.find('[data-testid="block-groups-equal-0"]').exists()).toBe(false)
  })

  it('saqlangan blokda PATCH groups-settings; guruhlar bor bo`lsa 409 xabari ko`rsatiladi', async () => {
    api.blockGroupsSettings.mockRejectedValue(
      new ApiError('CONFLICT', 'Avval blokdagi guruhlarni o‘chiring', 409, []),
    )
    const w = mountEditor([input({ blockId: 'b1', groupsEnabled: true })], [server()])
    await w.get('[data-testid="block-groups-enabled-0"] button').trigger('click')
    await flushPromises()
    expect(api.blockGroupsSettings).toHaveBeenCalledWith('session', 'e1', 'b1', {
      groupsEnabled: false,
    })
    expect(w.get('[data-testid="block-groups-error-0"]').text()).toContain('guruhlarni o‘chiring')
  })

  it('fayl blokida guruhlarni yoqish mumkin (kalit faol, eski taqiq matni yo`q)', () => {
    const w = mountEditor(
      [input({ blockId: 'b1' })],
      [server({ content: 'file', groupsEnabled: false })],
    )
    const sw = w.get('[data-testid="block-groups-enabled-0"] button')
    expect(sw.attributes('disabled')).toBeUndefined()
    expect(w.text()).not.toContain("yoqib bo'lmaydi")
  })

  it('guruhli fayl blokida "teng" kaliti ko`rinadi va fayl matnini ko`rsatadi', () => {
    const w = mountEditor(
      [input({ blockId: 'b1', groupsEnabled: true })],
      [server({ content: 'file', groupsEnabled: true })],
    )
    expect(w.find('[data-testid="block-groups-equal-0"]').exists()).toBe(true)
    expect(w.text()).toContain('umumiy ball bir xil')
  })
})

describe('MyBlockView: guruhli fayl + kalit bloki', () => {
  const ov = (id: string, questions: number, points: number, complete = true) => ({
    id,
    name: id === 'g1' ? '1-guruh' : '2-guruh',
    teacherId: id === 'g1' ? 'u1' : 'u2',
    mine: id === 'g1',
    canEdit: id === 'g1',
    delivery: 'screen',
    variants: [{ letter: 'A', kind: 'pdf', files: 1, questions, points }],
    questions,
    complete,
  })
  const fileView = (groups: unknown[]) => ({
    role: 'contributor',
    content: 'file',
    locked: false,
    lockReason: null,
    status: 'open',
    hasBank: false,
    hasFile: true,
    groupsEnabled: true,
    groupsEqual: true,
    groupId: null,
    delivery: 'screen',
    variants: [],
    questions: 0,
    groups,
  })
  const EditorStub = {
    props: ['sessionId', 'blockId', 'groupId'],
    emits: ['changed', 'state'],
    setup(_p: unknown, { expose }: { expose: (x: object) => void }) {
      expose({ save: vi.fn(), dirty: false })
    },
    template: '<div data-testid="editor-stub" :data-gid="groupId" />',
  }
  async function mountFile(groups: unknown[], viewOver: Partial<BlockGroupsView> = {}) {
    api.myBlock.mockResolvedValue(myBlock({ content: 'file' }))
    api.blockGroups.mockResolvedValue(
      view({ block: { ...view().block, content: 'file' }, ...viewOver }),
    )
    api.fileTest.mockResolvedValue(fileView(groups))
    const pinia = createPinia()
    setActivePinia(pinia)
    const { useAuthStore } = await import('@/stores/auth')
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

  it('fayl rejimida ham guruh kartalari; editorga tanlangan groupId beriladi; guruh almashganda qayta yuklanadi', async () => {
    const w = await mountFile([ov('g1', 5, 10), ov('g2', 5, 10)], {
      groups: [grp(), grp({ id: 'g2', name: '2-guruh', mine: false, canEdit: true })],
    })
    expect(api.blockGroups).toHaveBeenCalledWith('my', 'e1', 'b1')
    expect(api.fileTest).toHaveBeenCalledWith('e1', 'b1') // groupId siz: xulosa
    expect(w.get('[data-testid="group-card-g1"]').text()).toContain('10 ball')
    expect(w.find('[data-testid="groups-tabs"]').exists()).toBe(true)
    expect(w.get('[data-testid="editor-stub"]').attributes('data-gid')).toBe('g1')
    const first = w.get('[data-testid="editor-stub"]').element
    await w.get('[data-testid="group-card-g2"]').trigger('click')
    await flushPromises()
    const second = w.get('[data-testid="editor-stub"]')
    expect(second.attributes('data-gid')).toBe('g2')
    expect(second.element).not.toBe(first) // key: yangidan o'rnatilgan = qayta yuklash
  })

  it('boshqa o`qituvchi guruhi: tahrirlagich o`rniga faqat ko`rish xabari', async () => {
    const w = await mountFile([ov('g1', 5, 10), ov('g2', 5, 10)])
    await w.get('[data-testid="group-card-g2"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-testid="file-group-readonly"]').exists()).toBe(true)
    expect(w.find('[data-testid="editor-stub"]').exists()).toBe(false)
  })

  it('teng rejimda guruhlar savollar soni/ball bo`yicha farq qilsa ogohlantirish; teng bo`lsa yo`q', async () => {
    const w = await mountFile([ov('g1', 5, 10), ov('g2', 6, 12)])
    expect(w.find('[data-testid="groups-file-unequal"]').exists()).toBe(true)
    mounted.pop()!.unmount()
    document.body.innerHTML = ''
    const w2 = await mountFile([ov('g1', 5, 10), ov('g2', 5, 10)])
    expect(w2.find('[data-testid="groups-file-unequal"]').exists()).toBe(false)
  })

  it('"Guruh tarkibi" yorlig`i fayl rejimida ham ishlaydi (tahrirlagich yashirinadi)', async () => {
    const w = await mountFile([ov('g1', 5, 10), ov('g2', 5, 10)])
    await w.get('[data-testid="groups-tab-m"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-testid="myblock-members"]').exists()).toBe(true)
    expect(w.find('[data-testid="editor-stub"]').exists()).toBe(false)
  })

  it('fayl/kaliti bor guruhni tahrirlash oynasidan o`chirib bo`lmaydi: so`rov yuborilmaydi', async () => {
    const w = await mountFile([ov('g1', 5, 10), ov('g2', 5, 10)], {
      groups: [grp({ hasFileTest: true }), grp({ id: 'g2', mine: false, canEdit: false })],
    })
    await w.get('[data-testid="group-edit-g1"]').trigger('click')
    await flushPromises()
    const btn = document.body.querySelector('[data-testid="group-delete"]') as HTMLElement | null
    btn?.click()
    await flushPromises()
    expect(api.deleteBlockGroup).not.toHaveBeenCalled()
  })
})

describe('UngroupedAssign: guruhsizlarni bir bosishda guruhga qo`yish', () => {
  it('guruhsiz bo`lmasa hech narsa; bo`lsa tugmalar PUT assign ni chaqiradi', async () => {
    api.blockGroups.mockResolvedValueOnce(view({ ungrouped: 0, participants: [] }))
    const w0 = mount(UngroupedAssign, {
      props: { sessionId: 'e1', blocks: [{ id: 'b1', title: 'Ingliz tili' }] },
      global: { plugins: [createPinia(), i18n] },
    })
    mounted.push(w0)
    await flushPromises()
    expect(w0.find('[data-testid="ungrouped-assign"]').exists()).toBe(false)

    api.blockGroups.mockResolvedValue(view({ role: 'composer' }))
    api.assignBlockGroups.mockResolvedValue(view({ ungrouped: 0 }))
    const w = mount(UngroupedAssign, {
      props: { sessionId: 'e1', blocks: [{ id: 'b1', title: 'Ingliz tili' }] },
      global: { plugins: [createPinia(), i18n] },
    })
    mounted.push(w)
    await flushPromises()
    expect(api.blockGroups).toHaveBeenLastCalledWith('session', 'e1', 'b1')
    expect(w.get('[data-testid="ungrouped-assign"]').text()).toContain("1 o'quvchi guruhsiz")
    await w.get('[data-testid="ungrouped-put-p4-g2"]').trigger('click')
    await flushPromises()
    expect(api.assignBlockGroups).toHaveBeenCalledWith('session', 'e1', 'b1', [
      { key: 'p4', groupId: 'g2' },
    ])
    expect(w.emitted('changed')).toBeTruthy()
  })
})

describe('Natijalar: guruh kesimi', () => {
  const row = (over: Partial<ExamResultRow>): ExamResultRow => ({
    key: 'k',
    kind: 'student',
    fullName: 'Ism',
    className: '7-A',
    status: 'submitted',
    earned: 5,
    max: 10,
    percent: 50,
    passed: null,
    answered: 3,
    total: 3,
    timeSpentSec: 600,
    warnings: 0,
    essayPending: 0,
    rank: 1,
    ...over,
  })
  const results = (withGroups: boolean): ExamResultsResponse => ({
    session: {
      id: 'e1',
      title: 'Nazorat',
      status: 'closed',
      resultsMode: 'score',
      resultsPublished: false,
      publishedAt: null,
      passPercent: null,
      scheduledStart: '2026-12-01T05:00:00.000Z',
      endsAt: '2026-12-01T05:40:00.000Z',
    },
    summary: {
      participants: 2,
      started: 2,
      submitted: 2,
      averagePercent: 60,
      maxPercent: 70,
      minPercent: 50,
      passPercent: null,
      passRate: null,
      passedCount: 0,
      essayPending: 0,
    },
    rows: [
      row({
        key: 'a',
        fullName: 'Aliyev Vali',
        rank: 1,
        percent: 70,
        ...(withGroups ? { groups: [{ blockId: 'b1', groupId: 'g1', name: '1-guruh' }] } : {}),
      }),
      row({
        key: 'b',
        fullName: 'Bobur Karimov',
        rank: 2,
        percent: 50,
        ...(withGroups ? { groups: [{ blockId: 'b1', groupId: 'g2', name: '2-guruh' }] } : {}),
      }),
    ],
    ...(withGroups
      ? {
          groupStats: [
            {
              blockId: 'b1',
              groups: [
                {
                  groupId: 'g1',
                  name: '1-guruh',
                  teacherId: 'u1',
                  teacherName: 'Aliyeva M.',
                  participants: 12,
                  submitted: 12,
                  averageEarned: 5.9,
                  averageMax: 8,
                  averagePercent: 73.8,
                },
                {
                  groupId: 'g2',
                  name: '2-guruh',
                  teacherId: 'u2',
                  teacherName: "G'aniyeva D.",
                  participants: 11,
                  submitted: 10,
                  averageEarned: 6.8,
                  averageMax: 10,
                  averagePercent: 68,
                },
              ],
            },
          ],
        }
      : {}),
  })
  const open = async () => {
    const r = await mountRoute(
      ExamResultsView,
      '/exams/sessions/e1/results',
      '/exams/sessions/:id/results',
      'school_admin',
    )
    await r.w.get('[data-testid="view-table"]').trigger('click')
    await flushPromises()
    return r.w
  }

  it('groupStats jadvali, "Guruh" ustuni va filtri; teng emas izohi', async () => {
    api.sessionResults.mockResolvedValue(results(true))
    const w = await open()
    const st = w.get('[data-testid="group-stats"]')
    expect(st.text()).toContain('Aliyeva M.')
    expect(st.get('[data-testid="group-stat-g1"] [data-testid="gs-score"]').text()).toBe('5.9 / 8')
    expect(st.get('[data-testid="group-stat-g2"] [data-testid="gs-percent"]').text()).toContain(
      '68%',
    )
    expect(st.get('[data-testid="group-stat-g2"] [data-testid="gs-students"]').text()).toBe('10/11')
    expect(w.find('[data-testid="group-stats-unequal"]').exists()).toBe(true) // 8 va 10
    expect(w.find('[data-testid="col-group"]').exists()).toBe(true)
    expect(w.findAll('[data-testid="cell-group"]').map((c) => c.text())).toEqual([
      '1-guruh',
      '2-guruh',
    ])
    const sel = w.get('[data-testid="filter-group"]')
    await sel.setValue('g2')
    expect(w.findAll('[data-testid="result-row"]')).toHaveLength(1)
    expect(w.get('[data-testid="cell-name"]').text()).toBe('Bobur Karimov')
  })

  it('guruh maydoni yo`q bo`lsa hech narsa ko`rinmaydi', async () => {
    api.sessionResults.mockResolvedValue(results(false))
    const w = await open()
    expect(w.find('[data-testid="group-stats"]').exists()).toBe(false)
    expect(w.find('[data-testid="col-group"]').exists()).toBe(false)
    expect(w.find('[data-testid="filter-group"]').exists()).toBe(false)
  })
})

describe('ParticipantsPanel: guruhsiz qolganlar haqida ogohlantirish', () => {
  it('addParticipants javobida ungroupedInGroupBlocks bo`lsa ogohlantirish va havola ko`rinadi', async () => {
    api.classOptions.mockResolvedValue([{ id: 'c1', name: '7-A', grade: 7, studentsCount: 20 }])
    api.addParticipants.mockResolvedValue({
      added: 20,
      skipped: 0,
      total: 20,
      ungroupedInGroupBlocks: [{ blockId: 'b1', title: 'Ingliz tili', count: 20 }],
    })
    const { router } = await mountRoute(
      {
        components: { ParticipantsPanel },
        template:
          "<ParticipantsPanel :session=\"{ id: 'e1', classes: [{ id: 'c1' }], type: 'quiz' }\" :meta=\"{ isAdministration: true }\" />",
      },
      '/x',
      '/x',
      'school_admin',
    )
    void router
    await flushPromises()
    ;(document.body.querySelector('[data-testid="add-class-c1"]') as HTMLElement).click()
    await flushPromises()
    const warn = document.body.querySelector('[data-testid="ungrouped-warning"]')!
    expect(warn.textContent).toContain("Ingliz tili: 20 o'quvchi guruhsiz qoldi")
    const link = document.body.querySelector(
      '[data-testid="ungrouped-link-b1"]',
    ) as HTMLAnchorElement
    expect(link.getAttribute('href')).toContain('/exams/blocks/e1/b1')
    expect(link.getAttribute('href')).toContain('tab=m')
  })
})
