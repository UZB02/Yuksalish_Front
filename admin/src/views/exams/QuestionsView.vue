<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { storeToRefs } from 'pinia'
import {
  Archive,
  ArchiveRestore,
  Copy,
  Eye,
  FileQuestion,
  Filter,
  Image as ImageIcon,
  Pencil,
  Plus,
  Search,
  Share2,
  Sigma,
  Trash2,
} from 'lucide-vue-next'
import { examsApi } from '@/api/exams.api'
import type {
  ExamTopic,
  Question,
  QuestionListItem,
  QuestionStats,
  QuestionSharing,
  QuestionStatus,
  QuestionType,
} from '@/api/types'
import NeedsSchool from '@/components/domain/NeedsSchool.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseCheckbox from '@/components/ui/BaseCheckbox.vue'
import BasePagination from '@/components/ui/BasePagination.vue'
import DropdownMenu, { type DropdownItem } from '@/components/ui/DropdownMenu.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { useBodyLock } from '@/composables/useBodyLock'
import { useConfirm } from '@/composables/useConfirm'
import { useDebounce } from '@/composables/useDebounce'
import { useNeedsSchool } from '@/composables/useNeedsSchool'
import { usePagination } from '@/composables/usePagination'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import { useSchoolContextStore } from '@/stores/school-context'
import { errorMessage } from '@/utils/errors'
import { DIFFICULTIES, QUESTION_TYPES } from '@/utils/examQuestion'
import ExamBreadcrumb from '@/components/exams/ExamBreadcrumb.vue'
import QuestionPanel from '@/components/exams/QuestionPanel.vue'
import ShareQuestionsModal from '@/components/exams/ShareQuestionsModal.vue'

const { t } = useI18n()
const router = useRouter()
const route = useRoute()
const toast = useToast()
const { confirm, state: confirmState } = useConfirm()
const needsSchool = useNeedsSchool()
const { schoolId } = storeToRefs(useSchoolContextStore())
const auth = useAuthStore()

/** 3-daraja: tanlangan MAVZU ichidagi savollar */
const topicId = computed(() => String(route.params.topicId))
const topic = ref<ExamTopic | null>(null)
const topicLoading = ref(true)
const topicForbidden = ref(false)

const filters = reactive({
  search: '',
  type: '' as '' | QuestionType,
  difficulty: '',
  status: '' as '' | QuestionStatus,
  mine: false,
  shared: false,
})
const debouncedSearch = useDebounce(
  computed(() => filters.search),
  350,
)

const list = usePagination<QuestionListItem>(
  ({ page, limit }) =>
    examsApi.listQuestions({
      page,
      limit,
      search: debouncedSearch.value || undefined,
      topicId: topicId.value,
      type: filters.type || undefined,
      difficulty: filters.difficulty ? Number(filters.difficulty) : undefined,
      status: filters.status || undefined,
      mine: filters.mine || undefined,
      shared: filters.shared || undefined,
    }),
  { limit: 20 },
)

const anyFilter = computed(
  () =>
    !!(
      filters.search ||
      filters.type ||
      filters.difficulty ||
      filters.status ||
      filters.mine ||
      filters.shared
    ),
)

const typeOptions = computed(() => [
  { value: '', label: t('exams.filters.allTypes') },
  ...QUESTION_TYPES.map((v) => ({ value: v, label: t(`exams.types.${v}`) })),
])
const difficultyOptions = computed(() => [
  { value: '', label: t('exams.filters.allDifficulties') },
  ...DIFFICULTIES.map((v) => ({ value: String(v), label: t(`exams.difficulty.${v}`) })),
])
const SELECT_CLASS =
  'h-9 min-w-0 rounded-lg border border-border bg-surface px-2 text-sm text-fg focus:border-primary-600 focus:outline-none focus:ring-1 focus:ring-primary-600'
const STATUS_DOT: Record<QuestionStatus, string> = {
  draft: 'bg-warning',
  active: 'bg-success',
  archived: 'bg-fg-muted',
}
const DIFFICULTY_BAR = { 1: 'bg-success', 2: 'bg-primary-600', 3: 'bg-danger' } as const
const DIFFICULTY_PILL = {
  1: 'bg-success-soft text-success',
  2: 'bg-primary-100 text-primary-700',
  3: 'bg-danger-soft text-danger',
} as const

// ---- Statistika qatori (status filtrisiz hisob; bosilsa filtr) ----
const stats = ref<QuestionStats | null>(null)
let statsSeq = 0
async function loadStats() {
  const my = ++statsSeq
  try {
    const r = await examsApi.questionStats({
      topicId: topicId.value,
      search: debouncedSearch.value || undefined,
      type: filters.type || undefined,
      difficulty: filters.difficulty ? Number(filters.difficulty) : undefined,
      status: filters.status || undefined,
      mine: filters.mine || undefined,
      shared: filters.shared || undefined,
    })
    if (my === statsSeq) stats.value = r ?? null
  } catch {
    if (my === statsSeq) stats.value = null
  }
}
const statusTotal = computed(() =>
  stats.value
    ? stats.value.byStatus.active + stats.value.byStatus.draft + stats.value.byStatus.archived
    : 0,
)
const statusCells = computed(() => [
  {
    key: '' as const,
    label: t('exams.questions.statsTotal'),
    n: statusTotal.value,
    tone: 'text-fg',
  },
  {
    key: 'active' as const,
    label: t('exams.status.active'),
    n: stats.value?.byStatus.active ?? 0,
    tone: 'text-success',
  },
  {
    key: 'draft' as const,
    label: t('exams.status.draft'),
    n: stats.value?.byStatus.draft ?? 0,
    tone: 'text-warning',
  },
  {
    key: 'archived' as const,
    label: t('exams.status.archived'),
    n: stats.value?.byStatus.archived ?? 0,
    tone: 'text-fg-muted',
  },
])
const difficultyBars = computed(() => {
  const by = stats.value?.byDifficulty
  const sum = by ? by[1] + by[2] + by[3] : 0
  return DIFFICULTIES.map((d) => ({
    d,
    n: by?.[d] ?? 0,
    pct: sum ? ((by?.[d] ?? 0) / sum) * 100 : 0,
    label: t(`exams.difficulty.${d}`),
  }))
})
function setStatus(s: '' | QuestionStatus) {
  filters.status = s && filters.status === s ? '' : s
}
function toggleDifficulty(d: number) {
  filters.difficulty = filters.difficulty === String(d) ? '' : String(d)
}
function toggleType(k: QuestionType) {
  filters.type = filters.type === k ? '' : k
}

// ---- Ommaviy tanlash va holat o'zgartirish ----
const selected = ref<Set<string>>(new Set())
/** "Barcha N ta savol" rejimi: tanlov serverda mavzu (+holat filtri) bo'yicha */
const allMode = ref(false)
const bulkBusy = ref(false)
const draftCount = ref(0)

const isAdministration = computed(
  () => auth.user?.role !== 'teacher' || auth.hasPermission('exams.manage'),
)
const editable = computed(() => list.items.value.filter((q) => q.canEdit))
const allPageSelected = computed(
  () => editable.value.length > 0 && editable.value.every((q) => selected.value.has(q.id)),
)
/** Qidiruv/tur/qiyinlik/muallif filtrlarini serverdagi ommaviy amal bilvosita qo'llay olmaydi */
const onlyStatusFilter = computed(
  () => !(filters.search || filters.type || filters.difficulty || filters.mine || filters.shared),
)
const canSelectAllFiltered = computed(
  () =>
    allPageSelected.value && list.total.value > list.items.value.length && onlyStatusFilter.value,
)
const selectedCount = computed(() => (allMode.value ? list.total.value : selected.value.size))

function clearSelection() {
  selected.value = new Set()
  allMode.value = false
}
function togglePage(on: boolean) {
  allMode.value = false
  selected.value = on ? new Set(editable.value.map((q) => q.id)) : new Set()
}
function toggleOne(id: string, on: boolean) {
  allMode.value = false
  const s = new Set(selected.value)
  if (on) s.add(id)
  else s.delete(id)
  selected.value = s
}
// Sahifa/filtr o'zgarsa tanlov tozalanadi
watch(
  () => list.items.value,
  () => clearSelection(),
)

async function loadDraftCount() {
  try {
    const r = await examsApi.listQuestions({
      topicId: topicId.value,
      status: 'draft',
      limit: 1,
      mine: isAdministration.value ? undefined : true,
    })
    draftCount.value = r.meta.total
  } catch {
    draftCount.value = 0
  }
}

// ---- Tanlangan savol: o'ng panel (lg+) yoki pastdan oyna ----
const selId = ref<string | null>(null)
const sheetOpen = ref(false)
const isLg = ref(true)
const detailCache = new Map<string, Question>()
const detail = ref<Question | null>(null)
const detailLoading = ref(false)
const detailFailed = ref(false)
let detailSeq = 0
/** Ro'yxat yangilangach tanlov yo'qolsa (arxiv/o'chirish) shu o'rindagi qatorga o'tadi */
let keepIndex: number | null = null
const bodyLock = useBodyLock()

const selIndex = computed(() => list.items.value.findIndex((q) => q.id === selId.value))
const selItem = computed(() => (selIndex.value >= 0 ? list.items.value[selIndex.value]! : null))
const rowNumber = (i: number) => (list.page.value - 1) * list.limit.value + i + 1

async function loadDetail(id: string) {
  const cached = detailCache.get(id)
  if (cached) {
    detail.value = cached
    detailLoading.value = false
    detailFailed.value = false
    return
  }
  const my = ++detailSeq
  detail.value = null
  detailLoading.value = true
  detailFailed.value = false
  try {
    const q = await examsApi.getQuestion(id)
    if (!q) throw new Error('empty')
    detailCache.set(id, q)
    if (my === detailSeq) detail.value = q
  } catch {
    if (my === detailSeq) detailFailed.value = true
  } finally {
    if (my === detailSeq) detailLoading.value = false
  }
}
watch(selId, (id) => {
  ++detailSeq
  detail.value = null
  detailFailed.value = false
  detailLoading.value = false
  if (id) void loadDetail(id)
})
watch(
  () => list.items.value,
  (items) => {
    if (selId.value && items.some((q) => q.id === selId.value)) return
    const at = keepIndex === null ? 0 : Math.min(keepIndex, items.length - 1)
    keepIndex = null
    selId.value = isLg.value ? (items[at]?.id ?? null) : null
    if (!selId.value) sheetOpen.value = false
  },
)
watch(isLg, (lg) => {
  if (lg) {
    sheetOpen.value = false
    if (!selId.value) selId.value = list.items.value[0]?.id ?? null
  }
})
watch(sheetOpen, (on) => bodyLock.set(on))

function select(id: string) {
  selId.value = id
  if (!isLg.value) sheetOpen.value = true
}
function step(delta: -1 | 1) {
  const items = list.items.value
  if (!items.length) return
  const i = selIndex.value < 0 ? 0 : Math.max(0, Math.min(items.length - 1, selIndex.value + delta))
  const id = items[i]!.id
  if (id === selId.value) return
  selId.value = id
  void nextTick(() =>
    document.querySelector(`[data-row-id="${id}"]`)?.scrollIntoView?.({ block: 'nearest' }),
  )
}

function isTyping(el: EventTarget | null) {
  if (!(el instanceof HTMLElement)) return false
  if (el.isContentEditable) return true
  const tag = el.tagName
  if (tag === 'SELECT' || tag === 'TEXTAREA') return true
  return tag === 'INPUT' && !['checkbox', 'radio'].includes((el as HTMLInputElement).type)
}
function onKeydown(e: KeyboardEvent) {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return
  if (confirmState.open) return
  if (e.key === 'Escape') {
    if (sheetOpen.value) sheetOpen.value = false
    else if (moreOpen.value) moreOpen.value = false
    return
  }
  if (needsSchool.value || !topic.value) return
  if (isTyping(e.target)) return
  const target = e.target instanceof HTMLElement ? e.target : null
  // Ochiq menyu/oyna ichida o'z klaviaturasi ishlaydi
  if (target?.closest('[role="menu"], [role="listbox"]')) return
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    if (!list.items.value.length) return
    e.preventDefault()
    step(e.key === 'ArrowDown' ? 1 : -1)
  } else if (e.key === 'Enter') {
    // Fokus tugma/havolada bo'lsa uning o'z amali ishlaydi
    if (target && target !== document.body) return
    if (selItem.value) {
      e.preventDefault()
      void open(selItem.value)
    }
  }
}
let mql: MediaQueryList | null = null
const onMql = () => {
  isLg.value = !!mql?.matches
}
onMounted(() => {
  document.addEventListener('keydown', onKeydown)
  document.addEventListener('pointerdown', onOutside)
  if (typeof window.matchMedia === 'function') {
    mql = window.matchMedia('(min-width: 1024px)')
    isLg.value = mql.matches
    mql.addEventListener?.('change', onMql)
  }
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  document.removeEventListener('pointerdown', onOutside)
  mql?.removeEventListener?.('change', onMql)
  bodyLock.set(false)
})

// ---- "Yana" ochiladigan filtrlar ----
const moreOpen = ref(false)
const moreWrap = ref<HTMLElement | null>(null)
const moreCount = computed(() => [filters.mine, filters.shared].filter(Boolean).length)
function onOutside(e: Event) {
  if (moreOpen.value && !moreWrap.value?.contains(e.target as Node)) moreOpen.value = false
}

async function refreshAll() {
  detailCache.clear()
  await Promise.all([list.load(), loadStats(), loadDraftCount()])
}

async function runBulk(
  toStatus: 'active' | 'draft' | 'archived',
  scope: 'selection' | 'drafts' = 'selection',
) {
  if (toStatus === 'archived') {
    const ok = await confirm({
      title: t('exams.bulk.archiveTitle'),
      message: t('exams.bulk.archiveText', { n: selectedCount.value }),
      confirmText: t('exams.actions.archive'),
      variant: 'danger',
    })
    if (!ok) return
  } else if (scope === 'drafts') {
    const ok = await confirm({
      title: t('exams.bulk.activateAllTitle'),
      message: t('exams.bulk.activateAllText', { n: draftCount.value }),
      confirmText: t('exams.bulk.activate'),
    })
    if (!ok) return
  }
  const body =
    scope === 'drafts'
      ? { topicId: topicId.value, fromStatus: 'draft' as const, toStatus }
      : allMode.value
        ? { topicId: topicId.value, fromStatus: filters.status || undefined, toStatus }
        : { ids: [...selected.value], toStatus }
  bulkBusy.value = true
  try {
    const r = await examsApi.bulkStatus(body)
    const msg = t('exams.bulk.done', { updated: r.updated })
    if (r.skipped.length) {
      toast.error(
        `${msg} ${t('exams.bulk.skipped', { n: r.skipped.length })}: ${[...new Set(r.skipped.map((x) => x.reason))].slice(0, 3).join('; ')}`,
      )
    } else toast.success(msg)
    clearSelection()
    keepIndex = Math.max(selIndex.value, 0)
    await refreshAll()
  } catch (e) {
    toast.error(errorMessage(e, t))
  } finally {
    bulkBusy.value = false
  }
}

// ---- Ulashish (bitta savol / tanlanganlar / butun mavzu) ----
type ShareTarget = { kind: 'one'; id: string } | { kind: 'many' } | { kind: 'topic' }
const shareTarget = ref<ShareTarget | null>(null)
const shareInitial = ref<QuestionSharing | null>(null)
const shareBusy = ref(false)
const shareCount = computed(() => (shareTarget.value?.kind === 'many' ? selectedCount.value : 0))

async function openShare(target: ShareTarget) {
  shareInitial.value = null
  if (target.kind === 'one') {
    // Hozirgi ulashish to'liq savoldan olinadi (panel keshida bo'lsa shundan)
    try {
      const q = detailCache.get(target.id) ?? (await examsApi.getQuestion(target.id))
      if (q) {
        detailCache.set(target.id, q)
        shareInitial.value = q.sharing ?? null
      }
    } catch {
      toast.error(t('exams.questions.panel.loadFailed'))
      return
    }
  }
  shareTarget.value = target
}
async function submitShare(sharing: QuestionSharing) {
  const target = shareTarget.value
  if (!target) return
  const n =
    target.kind === 'one'
      ? 1
      : target.kind === 'topic'
        ? (topic.value?.questionsCount ?? 0)
        : selectedCount.value
  if (sharing.mode !== 'private' && (target.kind === 'topic' || n >= 20)) {
    const ok = await confirm({
      title: t('exams.sharing.title'),
      message: t('exams.sharing.confirmText', { n }),
      confirmText: t('exams.sharing.apply'),
    })
    if (!ok) return
  }
  const body =
    target.kind === 'one'
      ? { ids: [target.id], sharing }
      : target.kind === 'topic'
        ? { topicId: topicId.value, sharing }
        : allMode.value
          ? { topicId: topicId.value, fromStatus: filters.status || undefined, sharing }
          : { ids: [...selected.value], sharing }
  shareBusy.value = true
  try {
    const r = await examsApi.bulkSharing(body)
    const msg = t('exams.sharing.result', {
      updated: r.updated,
      unchanged: r.unchanged,
      skipped: r.skipped.length,
    })
    if (r.skipped.length) {
      toast.error(`${msg}: ${[...new Set(r.skipped.map((x) => x.reason))].slice(0, 3).join('; ')}`)
    } else toast.success(msg)
    shareTarget.value = null
    if (target.kind === 'many') clearSelection()
    keepIndex = Math.max(selIndex.value, 0)
    await refreshAll()
  } catch (e) {
    toast.error(errorMessage(e, t))
  } finally {
    shareBusy.value = false
  }
}

async function loadTopic() {
  topicLoading.value = true
  topicForbidden.value = false
  try {
    topic.value = await examsApi.getTopic(topicId.value)
  } catch {
    topic.value = null
    topicForbidden.value = true
  } finally {
    topicLoading.value = false
  }
}

async function reload() {
  if (needsSchool.value) return
  await loadTopic()
  if (topic.value) {
    detailCache.clear()
    await list.reset()
    void loadStats()
    void loadDraftCount()
  }
}

onMounted(reload)
// Superadmin maktabni almashtirsa mavzu boshqa maktabga tegishli bo'lib qoladi: bankka qaytamiz
watch(schoolId, () => void router.replace({ name: 'exam-questions' }))
watch(topicId, () => void reload())
watch(
  () => [
    debouncedSearch.value,
    filters.type,
    filters.difficulty,
    filters.status,
    filters.mine,
    filters.shared,
  ],
  () => {
    if (!needsSchool.value && topic.value) {
      void list.reset()
      void loadStats()
    }
  },
)

function resetFilters() {
  Object.assign(filters, {
    search: '',
    type: '',
    difficulty: '',
    status: '',
    mine: false,
    shared: false,
  })
  moreOpen.value = false
}

const rowItems = (q: QuestionListItem): DropdownItem[] =>
  !q.canEdit
    ? // Ulashilgan savol: ko'rish va o'z qoralamangizga nusxa olish
      [
        { key: 'edit', label: t('exams.questions.view'), icon: Eye },
        { key: 'duplicate', label: t('exams.actions.duplicate'), icon: Copy },
      ]
    : [
        { key: 'edit', label: t('common.edit'), icon: Pencil },
        { key: 'duplicate', label: t('exams.actions.duplicate'), icon: Copy },
        { key: 'share', label: t('exams.sharing.share'), icon: Share2 },
        q.status === 'archived'
          ? { key: 'restore', label: t('exams.actions.restore'), icon: ArchiveRestore }
          : { key: 'archive', label: t('exams.actions.archive'), icon: Archive },
        // Istalgan holatdagi savol yumshoq o'chiriladi (sessiyalar savol nusxasini saqlaydi)
        {
          key: 'delete',
          label: t('common.delete'),
          icon: Trash2,
          danger: true,
          separator: true,
        },
      ]

const open = (q: QuestionListItem) =>
  router.push({ name: 'exam-question-edit', params: { id: q.id } })

async function onAction(q: QuestionListItem, key: string) {
  try {
    if (key === 'edit') return await open(q)
    if (key === 'share') return await openShare({ kind: 'one', id: q.id })
    if (key === 'duplicate') {
      const copy = await examsApi.duplicateQuestion(q.id)
      toast.success(t('exams.toast.duplicated'))
      return await router.push({ name: 'exam-question-edit', params: { id: copy.id } })
    }
    if (key === 'archive') {
      const ok = await confirm({
        title: t('exams.archiveTitle'),
        message: t('exams.archiveText'),
        confirmText: t('exams.actions.archive'),
      })
      if (!ok) return
      await examsApi.archiveQuestion(q.id)
      toast.success(t('exams.toast.archived'))
    } else if (key === 'restore') {
      await examsApi.restoreQuestion(q.id)
      toast.success(t('exams.toast.restored'))
    } else if (key === 'delete') {
      const ok = await confirm({
        title: t('exams.deleteTitle'),
        message: t('exams.deleteText'),
        confirmText: t('common.delete'),
        variant: 'danger',
      })
      if (!ok) return
      await examsApi.removeQuestion(q.id)
      toast.success(t('exams.toast.deleted'))
    }
    keepIndex = Math.max(
      list.items.value.findIndex((x) => x.id === q.id),
      0,
    )
    await refreshAll()
  } catch (e) {
    toast.error(errorMessage(e, t))
  }
}
function onPanelAction(key: string) {
  if (selItem.value) void onAction(selItem.value, key)
}
</script>

<template>
  <NeedsSchool v-if="needsSchool" />

  <div v-else-if="topicLoading" aria-busy="true">
    <Skeleton class="mb-4 h-5 w-72" />
    <Skeleton class="h-40 w-full" />
  </div>

  <div v-else-if="topicForbidden || !topic" class="card" data-testid="topic-forbidden">
    <EmptyState
      :title="t('exams.topics.forbiddenTitle')"
      :description="t('exams.topics.topicForbiddenText')"
    >
      <RouterLink :to="{ name: 'exam-questions' }">
        <BaseButton>{{ t('exams.bank.title') }}</BaseButton>
      </RouterLink>
    </EmptyState>
  </div>

  <template v-else>
    <ExamBreadcrumb
      class="!mb-2"
      :items="[
        { label: t('exams.bank.title'), to: { name: 'exam-questions' } },
        {
          label: topic.subjectName ?? '',
          to: { name: 'exam-subject', params: { subjectId: topic.subjectId } },
        },
        { label: topic.name },
      ]"
    />
    <!-- Sarlavha -->
    <header class="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
      <div class="min-w-0 flex-1 basis-60">
        <h1 class="truncate text-xl font-semibold leading-7 text-fg">{{ topic.name }}</h1>
        <p class="truncate text-sm text-fg-muted">
          {{ topic.description || t('exams.questions.description') }}
        </p>
      </div>
      <div class="flex flex-wrap gap-2">
        <BaseButton
          v-if="draftCount > 0"
          class="!h-9"
          variant="secondary"
          :loading="bulkBusy"
          data-testid="activate-all-drafts"
          @click="runBulk('active', 'drafts')"
        >
          {{ t('exams.bulk.activateAllDrafts', { n: draftCount }) }}
        </BaseButton>
        <BaseButton
          class="!h-9"
          variant="secondary"
          data-testid="share-topic"
          @click="openShare({ kind: 'topic' })"
        >
          <Share2 class="h-4 w-4" aria-hidden="true" /> {{ t('exams.sharing.shareTopic') }}
        </BaseButton>
        <!-- Word/Excel import va "Matnni joylash" endi "Savol qo'shish" sahifasi ichida -->
        <RouterLink :to="{ name: 'exam-question-create', query: { topicId } }">
          <BaseButton class="!h-9" data-testid="add-question"
            ><Plus class="h-4 w-4" aria-hidden="true" /> {{ t('exams.questions.add') }}</BaseButton
          >
        </RouterLink>
      </div>
    </header>

    <!-- Statistika qatori: bosilsa filtr -->
    <div
      v-if="stats"
      class="card mb-3 grid grid-cols-4 overflow-hidden lg:grid-cols-6"
      role="group"
      :aria-label="t('exams.questions.statsAria')"
      data-testid="questions-stats"
    >
      <button
        v-for="c in statusCells"
        :key="c.key || 'all'"
        type="button"
        class="-mb-px -mr-px border-b border-r border-border px-3 py-2 text-left hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600 sm:px-4"
        :class="filters.status === c.key ? 'bg-primary-50' : ''"
        :style="
          filters.status === c.key
            ? 'box-shadow: inset 0 -3px 0 rgb(var(--primary-600))'
            : undefined
        "
        :aria-pressed="filters.status === c.key"
        :data-testid="`stat-status-${c.key || 'all'}`"
        @click="setStatus(c.key)"
      >
        <p class="text-xl font-semibold leading-7 tabular-nums" :class="c.tone">{{ c.n }}</p>
        <p class="truncate text-xs text-fg-muted">{{ c.label }}</p>
      </button>
      <div class="col-span-4 -mb-px border-b border-border px-4 py-2 lg:col-span-2">
        <div class="flex h-2 overflow-hidden rounded-full bg-surface-muted">
          <button
            v-for="b in difficultyBars"
            :key="b.d"
            type="button"
            tabindex="-1"
            :class="[
              DIFFICULTY_BAR[b.d],
              filters.difficulty && filters.difficulty !== String(b.d) ? 'opacity-30' : '',
            ]"
            :style="{ width: `${b.pct}%` }"
            :aria-label="`${b.label}: ${b.n}`"
            @click="toggleDifficulty(b.d)"
          />
        </div>
        <div class="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
          <button
            v-for="b in difficultyBars"
            :key="b.d"
            type="button"
            class="inline-flex items-center gap-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
            :class="
              filters.difficulty === String(b.d)
                ? 'font-semibold text-fg'
                : 'text-fg-muted hover:text-fg'
            "
            :aria-pressed="filters.difficulty === String(b.d)"
            :data-testid="`stat-difficulty-${b.d}`"
            @click="toggleDifficulty(b.d)"
          >
            <span class="h-2 w-2 rounded-full" :class="DIFFICULTY_BAR[b.d]" aria-hidden="true" />
            {{ b.label }} <b class="tabular-nums text-fg">{{ b.n }}</b>
          </button>
          <span class="text-border" aria-hidden="true">|</span>
          <button
            v-for="k in QUESTION_TYPES"
            :key="k"
            type="button"
            class="focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
            :class="filters.type === k ? 'font-semibold text-fg' : 'text-fg-muted hover:text-fg'"
            :aria-pressed="filters.type === k"
            :data-testid="`stat-type-${k}`"
            @click="toggleType(k)"
          >
            {{ t(`exams.types.${k}`) }} <b class="tabular-nums text-fg">{{ stats.byType[k] }}</b>
          </button>
        </div>
      </div>
    </div>

    <!-- Asboblar qatori: filtrlar yoki (tanlov bo'lsa) ommaviy amallar -->
    <div
      class="mb-2 flex min-h-12 flex-wrap items-center gap-2 rounded-xl border px-3 py-1.5"
      :class="selectedCount > 0 ? 'border-primary-600 bg-primary-50' : 'border-border bg-surface'"
      data-testid="question-filters"
    >
      <BaseCheckbox
        v-if="editable.length > 0"
        class="shrink-0"
        :model-value="allPageSelected"
        :aria-label="t('exams.bulk.selectAll')"
        data-testid="select-page"
        @update:model-value="togglePage"
      />
      <template v-if="selectedCount > 0">
        <div class="flex flex-1 flex-wrap items-center gap-2" data-testid="bulk-bar">
          <b class="px-1 text-sm text-primary-700" data-testid="selected-count">
            {{ t('exams.bulk.selected', { n: selectedCount }) }}
          </b>
          <button
            v-if="canSelectAllFiltered && !allMode"
            type="button"
            class="text-sm text-primary-700 underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
            data-testid="select-all-filtered"
            @click="allMode = true"
          >
            {{ t('exams.bulk.selectAllN', { n: list.total.value }) }}
          </button>
          <span class="flex-1" />
          <BaseButton
            class="!h-9"
            :loading="bulkBusy"
            data-testid="bulk-active"
            @click="runBulk('active')"
          >
            {{ t('exams.bulk.activate') }}
          </BaseButton>
          <BaseButton
            class="!h-9"
            variant="secondary"
            :loading="bulkBusy"
            data-testid="bulk-draft"
            @click="runBulk('draft')"
          >
            {{ t('exams.bulk.toDraft') }}
          </BaseButton>
          <BaseButton
            class="!h-9"
            variant="secondary"
            data-testid="bulk-share"
            @click="openShare({ kind: 'many' })"
          >
            <Share2 class="h-4 w-4" aria-hidden="true" /> {{ t('exams.sharing.share') }}
          </BaseButton>
          <BaseButton
            class="!h-9"
            variant="secondary"
            :loading="bulkBusy"
            data-testid="bulk-archive"
            @click="runBulk('archived')"
          >
            {{ t('exams.actions.archive') }}
          </BaseButton>
          <BaseButton
            class="!h-9"
            variant="ghost"
            data-testid="bulk-cancel"
            @click="clearSelection"
            >{{ t('common.cancel') }}</BaseButton
          >
        </div>
      </template>
      <template v-else>
        <div class="relative min-w-[10rem] flex-1 basis-48">
          <Search
            class="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted"
            aria-hidden="true"
          />
          <input
            v-model="filters.search"
            type="search"
            :placeholder="t('exams.filters.search')"
            :aria-label="t('exams.filters.search')"
            class="block h-9 w-full rounded-lg border border-border bg-surface pl-8 pr-2 text-sm text-fg placeholder:text-fg-muted focus:border-primary-600 focus:outline-none focus:ring-1 focus:ring-primary-600"
            data-testid="filter-search"
          />
        </div>
        <div class="flex min-w-0 flex-wrap items-center gap-2">
          <select
            v-model="filters.type"
            :class="SELECT_CLASS"
            :aria-label="t('exams.fields.type')"
            data-testid="filter-type"
          >
            <option v-for="o in typeOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
          </select>
          <select
            v-model="filters.difficulty"
            :class="SELECT_CLASS"
            :aria-label="t('exams.fields.difficulty')"
            data-testid="filter-difficulty"
          >
            <option v-for="o in difficultyOptions" :key="o.value" :value="o.value">
              {{ o.label }}
            </option>
          </select>
          <div ref="moreWrap" class="relative">
            <BaseButton
              class="!h-9"
              :variant="moreCount ? 'secondary' : 'ghost'"
              aria-haspopup="true"
              :aria-expanded="moreOpen"
              data-testid="filter-more"
              @click="moreOpen = !moreOpen"
            >
              <Filter class="h-4 w-4" aria-hidden="true" />
              {{ t('exams.filters.more') }}{{ moreCount ? ` (${moreCount})` : '' }}
            </BaseButton>
            <div
              v-if="moreOpen"
              role="group"
              :aria-label="t('exams.filters.more')"
              class="absolute left-0 top-11 z-30 w-60 rounded-xl border border-border bg-surface p-2 shadow-lg sm:left-auto sm:right-0"
            >
              <BaseCheckbox
                v-model="filters.mine"
                class="rounded-lg px-2 py-2 hover:bg-surface-muted"
                :label="t('exams.filters.mine')"
                data-testid="filter-mine"
              />
              <BaseCheckbox
                v-model="filters.shared"
                class="rounded-lg px-2 py-2 hover:bg-surface-muted"
                :label="t('exams.filters.shared')"
                data-testid="filter-shared"
              />
            </div>
          </div>
          <BaseButton
            v-if="anyFilter"
            class="!h-9"
            variant="ghost"
            data-testid="filter-reset"
            @click="resetFilters"
          >
            {{ t('exams.filters.clear') }}
          </BaseButton>
        </div>
      </template>
    </div>

    <!-- Holatlar -->
    <div v-if="list.error.value" class="card p-4">
      <EmptyState :title="t('errors.loadFailed')" :description="errorMessage(list.error.value, t)">
        <BaseButton variant="secondary" @click="list.load()">{{ t('common.retry') }}</BaseButton>
      </EmptyState>
    </div>

    <div v-else-if="list.loading.value && list.items.value.length === 0" class="card space-y-2 p-4">
      <Skeleton v-for="n in 5" :key="n" class="h-11 w-full" />
    </div>

    <div v-else-if="list.items.value.length === 0" class="card">
      <EmptyState
        :icon="FileQuestion"
        :title="anyFilter ? t('exams.questions.noMatchTitle') : t('exams.questions.emptyTitle')"
        :description="anyFilter ? t('exams.questions.noMatchText') : t('exams.questions.emptyText')"
      >
        <BaseButton v-if="anyFilter" variant="secondary" @click="resetFilters">
          {{ t('exams.filters.reset') }}
        </BaseButton>
        <RouterLink v-else :to="{ name: 'exam-question-create', query: { topicId } }">
          <BaseButton>{{ t('exams.questions.add') }}</BaseButton>
        </RouterLink>
      </EmptyState>
    </div>

    <div
      v-else
      class="grid grid-cols-1 items-start gap-3 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_400px]"
    >
      <div class="card min-w-0" data-testid="questions-card">
        <ul :aria-busy="list.loading.value">
          <li
            v-for="(q, i) in list.items.value"
            :key="q.id"
            class="flex h-11 items-center gap-2 border-b border-border px-3 transition-colors last:border-0"
            :class="[
              selId === q.id ? 'bg-primary-50' : 'hover:bg-surface-muted',
              list.loading.value ? 'opacity-60' : '',
            ]"
            :style="
              selId === q.id ? 'box-shadow: inset 3px 0 0 rgb(var(--primary-600))' : undefined
            "
            :data-row-id="q.id"
            :data-selected="selId === q.id"
            data-testid="question-row"
          >
            <BaseCheckbox
              class="shrink-0"
              :model-value="selected.has(q.id) || (allMode && q.canEdit)"
              :disabled="!q.canEdit"
              :aria-label="`${t('exams.bulk.selectOne')}: ${t('exams.questions.panel.rowLabel', { n: rowNumber(i) })}`"
              :data-testid="`select-${q.id}`"
              @update:model-value="toggleOne(q.id, $event)"
            />
            <span class="w-6 shrink-0 text-right text-xs tabular-nums text-fg-muted">{{
              rowNumber(i)
            }}</span>
            <span
              class="h-2 w-2 shrink-0 rounded-full"
              :class="STATUS_DOT[q.status]"
              :title="t(`exams.status.${q.status}`)"
              data-testid="row-status"
              ><span class="sr-only">{{ t(`exams.status.${q.status}`) }}</span></span
            >
            <button
              type="button"
              class="min-w-0 flex-1 truncate text-left text-sm text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
              :class="[
                selId === q.id ? 'font-medium' : '',
                q.status === 'archived' ? 'text-fg-muted' : '',
              ]"
              :aria-current="selId === q.id ? 'true' : undefined"
              data-testid="row-open"
              @click="select(q.id)"
            >
              <span data-testid="row-preview">{{ q.preview || t('exams.questions.noText') }}</span>
            </button>
            <span v-if="!q.canEdit" class="sr-only">{{ t('exams.questions.readOnly') }}</span>
            <span class="hidden items-center gap-1 text-fg-muted sm:flex">
              <Sigma
                v-if="q.hasMath"
                class="h-3.5 w-3.5"
                :title="t('exams.questions.hasMath')"
                :aria-label="t('exams.questions.hasMath')"
              />
              <ImageIcon
                v-if="q.hasImage"
                class="h-3.5 w-3.5"
                :title="t('exams.questions.hasImage')"
                :aria-label="t('exams.questions.hasImage')"
              />
              <Eye
                v-if="q.sharedWithMe"
                class="h-3.5 w-3.5 text-primary-700"
                :title="t('exams.sharing.badgeWithMe')"
                :aria-label="t('exams.sharing.badgeWithMe')"
                data-testid="badge-shared-with-me"
              />
              <Share2
                v-else-if="q.isShared"
                class="h-3.5 w-3.5 text-primary-700"
                :title="t('exams.sharing.badge')"
                :aria-label="t('exams.sharing.badge')"
                data-testid="badge-shared"
              />
            </span>
            <span class="hidden w-28 shrink-0 truncate text-xs text-fg-muted xl:block">{{
              t(`exams.types.${q.type}`)
            }}</span>
            <span class="flex w-16 shrink-0 justify-end">
              <span
                class="inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium"
                :class="DIFFICULTY_PILL[q.difficulty]"
                >{{ t(`exams.difficulty.${q.difficulty}`) }}</span
              >
            </span>
            <span
              class="hidden w-14 shrink-0 whitespace-nowrap text-right text-xs tabular-nums text-fg-muted sm:block"
              >{{ t('exams.points', { n: q.points }) }}</span
            >
            <DropdownMenu
              :items="rowItems(q)"
              :label="t('exams.questions.moreActions')"
              @select="onAction(q, $event)"
            />
          </li>
        </ul>

        <BasePagination
          v-if="list.total.value > list.limit.value"
          :page="list.page.value"
          :total-pages="list.totalPages.value"
          :total="list.total.value"
          :limit="list.limit.value"
          @change="list.setPage"
        />
      </div>

      <!-- O'ng ko'rish paneli (lg+). Sticky o'ramda: aylantirganda birga yuradi -->
      <div class="sticky top-[4.75rem] hidden min-w-0 self-start lg:block">
        <QuestionPanel
          v-if="selItem"
          variant="panel"
          :item="selItem"
          :detail="detail"
          :loading="detailLoading"
          :failed="detailFailed"
          :num="rowNumber(selIndex)"
          :position="selIndex + 1"
          :count="list.items.value.length"
          @step="step"
          @action="onPanelAction"
          @retry="selId && loadDetail(selId)"
        />
      </div>
    </div>

    <!-- Telefon/planshet: pastdan chiqadigan oyna -->
    <div
      v-if="sheetOpen && selItem && !isLg"
      class="fixed inset-0 z-40 flex items-end bg-slate-950/50 lg:hidden"
      data-testid="question-sheet-backdrop"
      @click.self="sheetOpen = false"
    >
      <QuestionPanel
        variant="sheet"
        :item="selItem"
        :detail="detail"
        :loading="detailLoading"
        :failed="detailFailed"
        :num="rowNumber(selIndex)"
        :position="selIndex + 1"
        :count="list.items.value.length"
        @step="step"
        @action="onPanelAction"
        @close="sheetOpen = false"
        @retry="selId && loadDetail(selId)"
      />
    </div>
    <ShareQuestionsModal
      :open="!!shareTarget"
      :target="shareTarget?.kind ?? 'one'"
      :count="shareCount"
      :subject-id="topic.subjectId"
      :initial="shareInitial"
      :busy="shareBusy"
      @close="shareTarget = null"
      @submit="submitShare"
    />
  </template>
</template>
