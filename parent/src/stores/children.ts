import { reactive } from 'vue'
import { api, isNotFound } from '@/lib/http'
import type { Child, Section, Summary } from '@/lib/types'

const CKEY = 'ym-parent-child'

export const kids = reactive({
  children: [] as Child[],
  currentId: '',
  loaded: false,
  loading: false,
  error: false,
  /** true = ko'rinadi, false = sozlamada o'chiq (404), yo'q = noma'lum */
  sections: {} as Partial<Record<Section, boolean>>,
  summary: null as Summary | null,
  summaryLoading: false,
  summaryError: false,
})

export const currentChild = () => kids.children.find((c) => c.linkId === kids.currentId) ?? null

export function resetKids() {
  kids.children = []
  kids.currentId = ''
  kids.loaded = false
  kids.loading = false
  kids.error = false
  kids.sections = {}
  kids.summary = null
}

export const sectionOn = (s?: Section) => !s || kids.sections[s] !== false
export function markSection(s: Section, on: boolean) {
  kids.sections[s] = on
}

function remember(id: string) {
  try {
    localStorage.setItem(CKEY, id)
  } catch {
    /* jim */
  }
}
function recall(): string {
  try {
    return localStorage.getItem(CKEY) ?? ''
  } catch {
    return ''
  }
}

export async function loadChildren(prefer?: string): Promise<void> {
  kids.loading = true
  kids.error = false
  try {
    const r = await api<{ children: Child[] }>('/parent/children')
    kids.children = r.children
    const want = prefer || kids.currentId || recall()
    const keep = r.children.find((c) => c.linkId === want)
    const next = (keep ?? r.children[0])?.linkId ?? ''
    const changed = next !== kids.currentId
    kids.currentId = next
    if (changed) {
      kids.sections = {}
      kids.summary = null
    }
    kids.loaded = true
    if (next) {
      remember(next)
      void loadSummary()
    }
  } catch {
    kids.error = true
  } finally {
    kids.loading = false
  }
}

export function selectChild(id: string) {
  if (id === kids.currentId) return
  kids.currentId = id
  kids.sections = {}
  kids.summary = null
  remember(id)
  void loadSummary()
}

/** summary kalitlari bo'yicha bo'limlar holatini yangilaydi (kalit yo'q = sozlamada o'chiq) */
export function applySummary(s: Summary) {
  markSection('grades', 'grades' in s)
  markSection('attendance', 'attendance' in s)
  markSection('conduct', 'conduct' in s)
  markSection('rating', 'rating' in s)
  markSection('finance', 'finance' in s)
  markSection('events', s.events === true)
  markSection('surveys', s.surveys === true)
  markSection('homework', 'homework' in s)
  if (s.tomorrow) markSection('timetable', true)
}

export async function loadSummary(): Promise<void> {
  const id = kids.currentId
  if (!id) return
  kids.summaryLoading = true
  kids.summaryError = false
  try {
    const s = await api<Summary>(`/parent/children/${id}/summary`)
    if (id !== kids.currentId) return
    kids.summary = s
    applySummary(s)
  } catch (e) {
    if (id !== kids.currentId) return
    if (isNotFound(e)) {
      // farzand yoki kabinet o'chirilgan: ro'yxatni yangilaymiz
      kids.summary = null
      void loadChildren()
    } else kids.summaryError = true
  } finally {
    if (id === kids.currentId) kids.summaryLoading = false
  }
}

/** Menyu: summary bermaydigan bo'limlar (jadval, imtihon, sinf rahbari) mavjudligini tekshiradi */
export async function probeSections(): Promise<void> {
  const id = kids.currentId
  if (!id) return
  const probe = async (s: Section, path: string) => {
    if (kids.sections[s] !== undefined) return
    try {
      await api(`/parent/children/${id}/${path}`)
      if (id === kids.currentId) markSection(s, true)
    } catch (e) {
      if (isNotFound(e) && id === kids.currentId) markSection(s, false)
    }
  }
  await Promise.all([
    probe('timetable', 'timetable'),
    probe('exams', 'exams'),
    probe('homeroom', 'homeroom'),
  ])
}
