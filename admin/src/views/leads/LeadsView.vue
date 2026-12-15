<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { CalendarClock, FileSpreadsheet, Plus, Search, ShieldOff } from 'lucide-vue-next'
import { leadReportsApi, type LeadKpi } from '@/api/leadReports.api'
import { leadsApi, LEAD_SOURCES, LEAD_STAGES } from '@/api/leads.api'
import type { BoardCard, LeadListItem, LeadSource, LeadStage, MyLeadTask } from '@/api/leads.api'
import UpcomingEventsRow from '@/components/events/UpcomingEventsRow.vue'
import LeadsImportWizard from '@/components/leads/LeadsImportWizard.vue'
import LeadConvertModal from '@/components/leads/LeadConvertModal.vue'
import LeadsKanban from '@/components/leads/LeadsKanban.vue'
import LostReasonModal from '@/components/leads/LostReasonModal.vue'
import NewLeadDrawer from '@/components/leads/NewLeadDrawer.vue'
import TaskFormModal from '@/components/leads/TaskFormModal.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BasePagination from '@/components/ui/BasePagination.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import type { SelectOption } from '@/components/ui/BaseSelect.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { useDebounce } from '@/composables/useDebounce'
import { useLeadsBoard } from '@/composables/useLeadsBoard'
import type { DropResult } from '@/composables/useLeadsBoard'
import { usePagination } from '@/composables/usePagination'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import { useLeadsSettingsStore } from '@/stores/leadsSettings'
import { dueInfo, STAGE_TONE, timeOf } from '@/utils/leads'
import { num1, pctText } from '@/utils/leadReport'

const { t } = useI18n()
const router = useRouter()
const route = useRoute()
const toast = useToast()
const auth = useAuthStore()
const settings = useLeadsSettingsStore()

const canManage = computed(() => auth.hasPermission('leads.manage'))
const canConvert = computed(() => auth.hasPermission('leads.convert'))

// ---------- Ko'rinish (Voronka / Jadval) ----------
type View = 'board' | 'table'
const view = ref<View>(route.query.view === 'table' ? 'table' : 'board')
function setView(v: View) {
  view.value = v
  void router.replace({ query: { ...route.query, view: v === 'table' ? 'table' : undefined } })
}

// ---------- Filtrlar ----------
const q = ref('')
const qDebounced = useDebounce(q, 350)
const source = ref<'' | LeadSource>('')
const grade = ref('')
const ownerId = ref('')
const overdueOnly = ref(false)
const tableStage = ref<'' | LeadStage>('')
const sort = ref<'-createdAt' | 'nextActionAt'>('-createdAt')

const board = useLeadsBoard()

function filterValues() {
  return {
    q: qDebounced.value.trim() || undefined,
    source: source.value || undefined,
    ownerId: ownerId.value || undefined,
    targetGrade: grade.value === '' ? undefined : Number(grade.value),
  }
}

// ---------- Jadval ----------
const table = usePagination<LeadListItem>(
  ({ page, limit }) =>
    leadsApi.list({
      ...filterValues(),
      page,
      limit,
      stage: tableStage.value || undefined,
      overdue: overdueOnly.value || undefined,
      sort: sort.value,
    }),
  { limit: 20 },
)

async function reload() {
  if (view.value === 'board') {
    board.filters.value = filterValues()
    board.overdueOnly.value = overdueOnly.value
    await board.load()
  } else {
    await table.reset()
  }
}

watch([qDebounced, source, grade, ownerId, overdueOnly, tableStage, sort], () => void reload())
watch(view, () => void reload())

// ---------- Bugun (mening vazifalarim: muddati o'tgan + bugun) ----------
const todayTasks = ref<MyLeadTask[]>([])
const overdueCount = ref(0)
const todayLoading = ref(true)
async function loadToday() {
  try {
    const r = await leadsApi.myTasks()
    overdueCount.value = r.counts.overdue
    const end = new Date()
    end.setHours(24, 0, 0, 0)
    todayTasks.value = r.items.filter((x) => new Date(x.dueAt) < end)
  } catch {
    todayTasks.value = []
  } finally {
    todayLoading.value = false
  }
}
const TODAY_SHOWN = 6
const todayShown = computed(() => todayTasks.value.slice(0, TODAY_SHOWN))

// ---------- Ko'rsatkichlar: konversiya va birinchi aloqa (oxirgi 30 kun kogortasi) ----------
const kpi = ref<LeadKpi | null>(null)
async function loadKpi() {
  try {
    kpi.value = await leadReportsApi.kpi()
  } catch {
    kpi.value = null
  }
}

// ---------- Ko'rsatkichlar (board javobidagi sonlar) ----------
const stats = computed(() => [
  { key: 'open', value: board.openCount.value, tone: 'text-fg' },
  { key: 'won', value: board.columns.value.won.count, tone: 'text-success' },
  { key: 'lost', value: board.columns.value.lost.count, tone: 'text-fg' },
  {
    key: 'myOverdue',
    value: overdueCount.value,
    tone: overdueCount.value > 0 ? 'text-danger' : 'text-fg',
  },
  {
    key: 'conversion',
    value: pctText(kpi.value?.conversionPercent),
    tone: 'text-fg',
    hint: t('leads.stats.conversionHint', { days: kpi.value?.days ?? 30 }),
  },
  {
    key: 'firstContact',
    value:
      kpi.value?.avgFirstContactHours == null
        ? '—'
        : t('leads.report.staff.hours', { n: num1(kpi.value.avgFirstContactHours) }),
    tone: 'text-fg',
    hint: t('leads.stats.firstContactHint'),
  },
])

// ---------- Filtr variantlari ----------
const sourceOptions = computed<SelectOption[]>(() => [
  { value: '', label: t('leads.filters.source') },
  ...LEAD_SOURCES.map((s) => ({ value: s, label: t(`leads.sources.${s}`) })),
])
const gradeOptions = computed<SelectOption[]>(() => [
  { value: '', label: t('leads.filters.grade') },
  ...Array.from({ length: 12 }, (_, g) => ({
    value: String(g),
    label: g === 0 ? t('leads.gradePrep') : t('leads.grade', { n: g }),
  })),
])
const knownOwners = computed(() => {
  const list = [...board.owners.value].map(([id, name]) => ({ id, name }))
  const me = auth.user
  if (me && !list.some((o) => o.id === me.id)) list.push({ id: me.id, name: me.fullName })
  return list.filter((o) => o.name)
})
const ownerOptions = computed<SelectOption[]>(() => [
  { value: '', label: t('leads.filters.owner') },
  ...knownOwners.value.map((o) => ({
    value: o.id,
    label: o.id === auth.user?.id ? t('leads.form.ownerMe') : o.name,
  })),
])
const stageOptions = computed<SelectOption[]>(() => [
  { value: '', label: t('leads.filters.stage') },
  ...LEAD_STAGES.map((s) => ({ value: s, label: t(`leads.stages.${s}`) })),
])
const sortOptions = computed<SelectOption[]>(() => [
  { value: '-createdAt', label: t('leads.filters.sortNew') },
  { value: 'nextActionAt', label: t('leads.filters.sortNext') },
])

// ---------- Sudrash / menyu natijasi ----------
const now = ref(new Date())
let tick: ReturnType<typeof setInterval> | null = null

function report(r: DropResult) {
  if (r === 'won-blocked') toast.info(t('leads.board.wonBlocked'))
  else if (r === 'locked') toast.info(t('leads.board.locked'))
  else if (r === 'conflict') toast.error(t('leads.board.conflict'))
  else if (r === 'error') toast.error(t('leads.board.saveFailed'))
}

/** Qabul qilish ustasi (kartani "Qabul qilindi" ga tashlash, karta menyusi) */
const convertCard = ref<BoardCard | null>(null)
function openConvert(card: BoardCard) {
  convertCard.value = card
}
function findCard(id: string, stage: LeadStage): BoardCard | null {
  return board.columns.value[stage].cards.find((c) => c.id === id) ?? null
}

async function onDrop(id: string, from: LeadStage, to: LeadStage) {
  if (!canManage.value && !(to === 'won' && canConvert.value)) return
  const r = await board.drop(id, from, to, { canConvert: canConvert.value })
  if (r === 'convert') {
    const card = findCard(id, from)
    if (card) openConvert(card)
    return
  }
  report(r)
}
async function onConvertChanged() {
  await board.load(true)
}

function onReject(card: BoardCard) {
  void onDrop(card.id, card.stage, 'lost')
}

const lostSaving = ref(false)
const lostName = computed(() => board.pendingLostCard()?.childFullName ?? '')
async function confirmLost(p: { lostReason: string; lostNote?: string; remindAt?: string }) {
  lostSaving.value = true
  try {
    report(await board.confirmLost(p))
  } finally {
    lostSaving.value = false
  }
}

// ---------- Vazifa qo'shish (karta menyusidan) ----------
const taskLead = ref<BoardCard | null>(null)
async function onTaskSaved() {
  taskLead.value = null
  await Promise.all([board.load(true), loadToday()])
}

// ---------- Excel import ----------
const importOpen = ref(false)
async function onImported() {
  await Promise.all([reload(), loadToday(), loadKpi()])
}

// ---------- Yangi lid ----------
const drawerOpen = ref(false)
async function onCreated(id: string) {
  drawerOpen.value = false
  await Promise.all([reload(), loadToday()])
  void router.push({ name: 'lead-profile', params: { id } })
}

function openLead(id: string) {
  void router.push({ name: 'lead-profile', params: { id } })
}

function showStage(stage: LeadStage) {
  tableStage.value = stage
  setView('table')
}

const visible = computed(() => {
  const out = {} as Record<LeadStage, BoardCard[]>
  for (const s of LEAD_STAGES) out[s] = board.visibleCards(s, now.value)
  return out
})

const dueWords = computed(() => ({
  yesterday: t('leads.due.yesterday'),
  today: t('leads.due.today'),
  tomorrow: t('leads.due.tomorrow'),
}))
/** Bugungi vazifa: vaqti; boshqa kun (muddati o'tgan): "kecha" yoki sana */
function chipLabel(x: MyLeadTask): string {
  return new Date(x.dueAt).toDateString() === now.value.toDateString()
    ? timeOf(x.dueAt)
    : dueInfo(x.dueAt, now.value, dueWords.value).text
}
const rowDue = (l: LeadListItem) => dueInfo(l.nextActionAt, now.value, dueWords.value)

onMounted(() => {
  void settings.load()
  void reload()
  void loadToday()
  void loadKpi()
  tick = setInterval(() => (now.value = new Date()), 60_000)
})
onBeforeUnmount(() => {
  if (tick) clearInterval(tick)
})
</script>

<template>
  <div>
    <PageHeader :title="t('leads.title')" :description="t('leads.subtitle')">
      <template #actions>
        <div
          class="inline-flex rounded-lg border border-border bg-surface p-0.5"
          role="group"
          :aria-label="t('leads.view.label')"
        >
          <button
            v-for="v in ['board', 'table'] as const"
            :key="v"
            type="button"
            class="rounded-md px-3 py-1.5 text-sm font-medium transition-colors"
            :class="view === v ? 'bg-primary-600 text-white' : 'text-fg-muted hover:text-fg'"
            :aria-pressed="view === v"
            :data-testid="`view-${v}`"
            @click="setView(v)"
          >
            {{ t(`leads.view.${v}`) }}
          </button>
        </div>
        <BaseButton
          v-if="canManage"
          variant="secondary"
          data-testid="import-open"
          @click="importOpen = true"
        >
          <FileSpreadsheet class="h-4 w-4" aria-hidden="true" />{{ t('leadsImport.button') }}
        </BaseButton>
        <BaseButton v-if="canManage" data-testid="new-lead" @click="drawerOpen = true">
          <Plus class="h-4 w-4" aria-hidden="true" />{{ t('leads.new.button') }}
        </BaseButton>
      </template>
    </PageHeader>

    <!-- Ko'rsatkichlar -->
    <div class="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6" data-testid="stats">
      <div
        v-for="s in stats"
        :key="s.key"
        class="rounded-xl border border-border bg-surface px-4 py-3"
        :data-testid="`stat-${s.key}`"
      >
        <p class="text-[13px] text-fg-muted">{{ t(`leads.stats.${s.key}`) }}</p>
        <p class="mt-0.5 text-2xl font-semibold" :class="s.tone">{{ s.value }}</p>
        <p v-if="s.hint" class="mt-0.5 text-[12.5px] leading-snug text-fg-muted">{{ s.hint }}</p>
      </div>
    </div>

    <!-- Bugun -->
    <section
      class="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface px-4 py-3"
      :aria-label="t('leads.today.title')"
      data-testid="today-row"
    >
      <span class="inline-flex items-center gap-1.5 text-sm font-semibold text-fg">
        <CalendarClock class="h-4 w-4 text-primary-600" aria-hidden="true" />{{
          t('leads.today.title')
        }}
      </span>
      <Skeleton v-if="todayLoading" class="h-7 w-48" />
      <span v-else-if="todayTasks.length === 0" class="text-[13px] text-fg-muted">
        {{ t('leads.today.empty') }}
      </span>
      <button
        v-for="x in todayShown"
        :key="x.id"
        type="button"
        class="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] hover:bg-surface-muted"
        :class="x.isOverdue ? 'border-danger/40 text-danger' : 'border-border text-fg'"
        data-testid="today-chip"
        @click="openLead(x.leadId)"
      >
        <b class="font-semibold">{{ chipLabel(x) }}</b>
        {{ x.lead.childFullName }} · {{ t(`leads.taskTypes.${x.type}`) }}
      </button>
      <RouterLink
        v-if="todayTasks.length > TODAY_SHOWN"
        :to="{ name: 'lead-tasks' }"
        class="text-[13px] font-medium text-primary-700 hover:underline"
      >
        {{ t('leads.today.more', { n: todayTasks.length - TODAY_SHOWN }) }}
      </RouterLink>
    </section>

    <!-- Yaqin tadbirlar -->
    <UpcomingEventsRow />

    <!-- Filtrlar -->
    <div class="mb-4 flex flex-wrap items-end gap-2" role="search" data-testid="filters">
      <div class="relative w-full sm:w-64">
        <Search
          class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted"
          aria-hidden="true"
        />
        <input
          v-model="q"
          type="search"
          :placeholder="t('leads.filters.search')"
          :aria-label="t('leads.filters.search')"
          class="h-10 w-full rounded-lg border border-border bg-surface pl-9 pr-3 text-sm text-fg placeholder:text-fg-muted/70 focus:border-primary-500"
          data-testid="filter-search"
        />
      </div>
      <BaseSelect
        v-model="source"
        :options="sourceOptions"
        :aria-label="t('leads.filters.source')"
        class="w-[calc(50%-0.25rem)] sm:w-44"
      />
      <BaseSelect
        v-model="grade"
        :options="gradeOptions"
        :aria-label="t('leads.filters.grade')"
        class="w-[calc(50%-0.25rem)] sm:w-40"
      />
      <BaseSelect
        v-model="ownerId"
        :options="ownerOptions"
        :aria-label="t('leads.filters.owner')"
        class="w-[calc(50%-0.25rem)] sm:w-48"
      />
      <BaseSelect
        v-if="view === 'table'"
        v-model="tableStage"
        :options="stageOptions"
        :aria-label="t('leads.filters.stage')"
        class="w-[calc(50%-0.25rem)] sm:w-48"
      />
      <BaseSelect
        v-if="view === 'table'"
        v-model="sort"
        :options="sortOptions"
        :aria-label="t('leads.filters.sort')"
        class="w-[calc(50%-0.25rem)] sm:w-48"
      />
      <label class="inline-flex h-10 cursor-pointer items-center gap-2 text-sm text-fg">
        <input
          v-model="overdueOnly"
          type="checkbox"
          class="h-4 w-4 accent-primary-600"
          data-testid="filter-overdue"
        />
        {{ t('leads.filters.overdue') }}
      </label>
    </div>

    <!-- Voronka -->
    <template v-if="view === 'board'">
      <div
        v-if="board.loadError.value"
        class="rounded-xl border border-border bg-surface p-6 text-center"
        role="alert"
      >
        <p class="text-sm text-fg">{{ t('leads.loadError') }}</p>
        <BaseButton class="mt-3" variant="secondary" @click="reload()">{{
          t('common.retry')
        }}</BaseButton>
      </div>
      <LeadsKanban
        v-else
        :columns="board.columns.value"
        :visible="visible"
        :lost-reasons="board.lostReasons.value"
        :lost-count="board.columns.value.lost.count"
        :can-manage="canManage"
        :loading="board.loading.value"
        :now="now"
        :can-convert="canConvert"
        @drop="onDrop"
        @convert="openConvert"
        @open="openLead"
        @reject="onReject"
        @add-task="(c) => (taskLead = c)"
        @show-stage="showStage"
      />
    </template>

    <!-- Jadval -->
    <div v-else class="overflow-hidden rounded-xl border border-border bg-surface">
      <div v-if="table.error.value" class="p-6 text-center" role="alert">
        <p class="text-sm text-fg">{{ t('leads.loadError') }}</p>
        <BaseButton class="mt-3" variant="secondary" @click="table.load()">{{
          t('common.retry')
        }}</BaseButton>
      </div>
      <template v-else>
        <div class="overflow-x-auto">
          <table class="w-full min-w-full text-left text-sm" data-testid="leads-table">
            <caption class="sr-only">
              {{
                t('leads.title')
              }}
            </caption>
            <thead>
              <tr class="border-b border-border bg-surface-muted/60 text-[13px] text-fg-muted">
                <th scope="col" class="px-4 py-3 font-semibold">{{ t('leads.table.child') }}</th>
                <th scope="col" class="hidden px-4 py-3 font-semibold sm:table-cell">
                  {{ t('leads.table.grade') }}
                </th>
                <th scope="col" class="hidden px-4 py-3 font-semibold md:table-cell">
                  {{ t('leads.table.phone') }}
                </th>
                <th scope="col" class="hidden px-4 py-3 font-semibold lg:table-cell">
                  {{ t('leads.table.source') }}
                </th>
                <th scope="col" class="px-4 py-3 font-semibold">{{ t('leads.table.stage') }}</th>
                <th scope="col" class="px-4 py-3 font-semibold">{{ t('leads.table.next') }}</th>
                <th scope="col" class="hidden px-4 py-3 font-semibold lg:table-cell">
                  {{ t('leads.table.owner') }}
                </th>
              </tr>
            </thead>
            <tbody>
              <template v-if="table.loading.value && table.items.value.length === 0">
                <tr v-for="n in 6" :key="n" class="border-b border-border">
                  <td colspan="7" class="px-4 py-3"><Skeleton class="h-5 w-full" /></td>
                </tr>
              </template>
              <tr
                v-for="l in table.items.value"
                :key="l.id"
                class="cursor-pointer border-b border-border last:border-0 hover:bg-surface-muted/50"
                data-testid="lead-row"
                @click="openLead(l.id)"
              >
                <td class="px-4 py-3">
                  <button
                    type="button"
                    class="text-left font-medium text-fg hover:text-primary-700"
                    @click.stop="openLead(l.id)"
                  >
                    {{ l.childFullName }}
                  </button>
                  <span
                    v-if="l.piiPurgedAt"
                    class="ml-2 inline-flex items-center gap-1 text-[13px] text-fg-muted"
                    :title="t('leads.purge.cardTitle')"
                    data-testid="row-purged"
                  >
                    <ShieldOff class="h-3.5 w-3.5" aria-hidden="true" />{{ t('leads.purge.chip') }}
                  </span>
                  <p class="text-[13px] text-fg-muted md:hidden">{{ l.phone }}</p>
                </td>
                <td class="hidden px-4 py-3 text-fg sm:table-cell">
                  <template v-if="l.targetGrade !== null">{{
                    l.targetGrade === 0
                      ? t('leads.gradePrep')
                      : t('leads.grade', { n: l.targetGrade })
                  }}</template>
                </td>
                <td class="hidden whitespace-nowrap px-4 py-3 text-fg md:table-cell">
                  {{ l.phone }}
                </td>
                <td class="hidden px-4 py-3 text-fg lg:table-cell">
                  {{ t(`leads.sources.${l.source}`) }}
                </td>
                <td class="px-4 py-3">
                  <span
                    class="inline-flex items-center rounded-full px-2.5 py-0.5 text-[13px] font-medium"
                    :class="{
                      'bg-surface-muted text-fg-muted': STAGE_TONE[l.stage] === 'neutral',
                      'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300':
                        STAGE_TONE[l.stage] === 'info',
                      'bg-primary-100 text-primary-700': STAGE_TONE[l.stage] === 'primary',
                      'bg-warning-soft text-warning': STAGE_TONE[l.stage] === 'warning',
                      'bg-success-soft text-success': STAGE_TONE[l.stage] === 'success',
                      'bg-danger-soft text-danger': STAGE_TONE[l.stage] === 'danger',
                    }"
                    >{{ t(`leads.stages.${l.stage}`) }}</span
                  >
                </td>
                <td
                  class="whitespace-nowrap px-4 py-3"
                  :class="rowDue(l).overdue ? 'font-medium text-danger' : 'text-fg'"
                >
                  {{ rowDue(l).text || '—' }}
                </td>
                <td class="hidden px-4 py-3 text-fg lg:table-cell">
                  {{ l.owner?.fullName ?? '—' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <EmptyState
          v-if="!table.loading.value && table.items.value.length === 0"
          :title="t('leads.table.empty')"
        />
        <BasePagination
          v-if="table.total.value > 0"
          :page="table.page.value"
          :total-pages="table.totalPages.value"
          :total="table.total.value"
          :limit="table.limit.value"
          @change="table.setPage"
        />
      </template>
    </div>

    <LostReasonModal
      :open="!!board.pendingLost.value"
      :lead-name="lostName"
      :reasons="settings.lostReasons"
      :loading="lostSaving"
      @close="board.cancelLost()"
      @confirm="confirmLost"
    />
    <LeadConvertModal
      v-if="canConvert"
      :open="!!convertCard"
      :lead="convertCard"
      @close="convertCard = null"
      @changed="onConvertChanged"
      @finished="onConvertChanged"
    />
    <TaskFormModal
      :open="!!taskLead"
      :lead-id="taskLead?.id ?? null"
      :subtitle="taskLead?.childFullName"
      @close="taskLead = null"
      @saved="onTaskSaved"
    />
    <LeadsImportWizard
      v-if="canManage"
      :open="importOpen"
      @close="importOpen = false"
      @done="onImported"
    />
    <NewLeadDrawer
      :open="drawerOpen"
      :known-owners="knownOwners"
      @close="drawerOpen = false"
      @created="onCreated"
    />
  </div>
</template>
