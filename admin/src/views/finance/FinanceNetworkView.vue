<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'
import {
  financeApi,
  type NetworkAlert,
  type NetworkReport,
  type NetworkSchoolRow,
} from '@/api/finance.api'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { useSchoolContextStore } from '@/stores/school-context'
import { formatRate } from '@/utils/debtors'
import { financeErrorMessage } from '@/utils/financeErrors'
import { formatDayTimeTashkent, monthFull, monthShort, shortName } from '@/utils/financeFormat'
import { formatSom } from '@/utils/money'
import { todayTashkent } from '@/utils/scoring'

const { t } = useI18n()
const router = useRouter()
const schoolCtx = useSchoolContextStore()

const todayPeriod = todayTashkent().slice(0, 7)

/** O'quv yili (Sen..Avg) boshlanish yili */
function yearStartOf(period: string): number {
  const y = Number(period.slice(0, 4))
  return Number(period.slice(5, 7)) >= 9 ? y : y - 1
}
const currentYearStart = yearStartOf(todayPeriod)

const period = ref(todayPeriod)
const yearStart = computed(() => yearStartOf(period.value))
const data = ref<NetworkReport | null>(null)
const loading = ref(false)
const error = ref('')
let seq = 0

const yearMonths = computed(() => {
  const y = yearStart.value
  return [
    ...[9, 10, 11, 12].map((m) => `${y}-${String(m).padStart(2, '0')}`),
    ...[1, 2, 3, 4, 5, 6, 7, 8].map((m) => `${y + 1}-${String(m).padStart(2, '0')}`),
  ]
})

async function load() {
  const cur = ++seq
  loading.value = true
  error.value = ''
  try {
    const res = await financeApi.network({
      period: period.value,
      from: yearMonths.value[0],
      to: yearMonths.value[11],
    })
    if (cur !== seq) return
    data.value = res
  } catch (e) {
    if (cur !== seq) return
    error.value = financeErrorMessage(e, t)
    data.value = null
  } finally {
    if (cur === seq) loading.value = false
  }
}
onMounted(load)

function setPeriod(p: string) {
  if (p === period.value) return
  period.value = p
  void load()
}
function onYear(v: string) {
  const start = Number(v)
  if (!start || start === yearStart.value) return
  setPeriod(start === currentYearStart ? todayPeriod : `${start + 1}-08`)
}

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '')
const monthLabel = (p: string) => `${cap(monthFull(p))} ${p.slice(0, 4)}`
const monthName = computed(() => cap(monthFull(period.value)))
const monthLower = computed(() => monthFull(period.value))

const monthOptions = computed(() =>
  yearMonths.value.map((p) => ({
    value: p,
    label: t('finance.network.monthValue', { month: monthLabel(p) }),
  })),
)
const yearOptions = computed(() =>
  [0, 1, 2].map((i) => {
    const s = currentYearStart - i
    return { value: String(s), label: t('finance.network.yearValue', { from: s, to: s + 1 }) }
  }),
)

const schools = computed(() => data.value?.schools ?? [])
const totals = computed(() => data.value?.totals ?? null)
const activeSchools = computed(() => schools.value.filter((s) => s.enabled).length)

const dash = '—'
const som = (n: number) => formatSom(n)
const cashSplit = (cash: number | null) => (cash === null ? dash : `${cash} / ${100 - cash}`)

/** Yig'ilish chizig'i rangi: >=90 yashil, >=75 indigo, aks holda amber */
function rateTone(rate: number | null): string {
  if (rate === null) return 'bg-border'
  if (rate >= 90) return 'bg-success'
  if (rate >= 75) return 'bg-primary-600'
  return 'bg-warning'
}
const barWidth = (rate: number | null) => `${Math.max(0, Math.min(100, rate ?? 0))}%`

/** Oldingi oy yig'ilishi (shu yil oralig'ida bo'lsa) */
const prevRate = computed(() => {
  const months = data.value?.months ?? []
  const i = months.findIndex((m) => m.period === period.value)
  const prev = i > 0 ? months[i - 1] : null
  if (!prev || prev.charged <= 0) return null
  return { month: monthFull(prev.period), pct: formatRate((prev.collected / prev.charged) * 100) }
})

const firstOpenCash = computed(() => {
  const list = schools.value.filter((s) => s.openCashDays.count > 0)
  const s = list[0]
  if (!s) return ''
  const item = s.openCashDays.items[0]
  const first = item ? `${s.name} · ${dayMonth(item.date)}` : s.name
  return list.length > 1
    ? t('finance.network.kpiOpenCashMore', { first, n: list.length - 1 })
    : first
})

/** "2026-12-07" -> "7-dekabr" */
function dayMonth(date: string): string {
  return `${Number(date.slice(8, 10))}-${monthFull(date.slice(0, 7))}`
}
/** ISO vaqt -> "YYYY-MM-DD" (Asia/Tashkent) */
function dateTashkent(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tashkent',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(iso))
}

function open(schoolId: string) {
  schoolCtx.select(schoolId)
  void router.push({ name: 'finance-overview' })
}

// Grafik
const maxBar = computed(() =>
  Math.max(1, ...(data.value?.months ?? []).flatMap((m) => [m.charged, m.collected])),
)
const chartMonths = computed(() =>
  (data.value?.months ?? []).map((m) => {
    const future = m.period > todayPeriod
    return {
      ...m,
      future,
      hCharged: future ? '0%' : `${Math.max(0, (m.charged / maxBar.value) * 100)}%`,
      hCollected: future ? '0%' : `${Math.max(0, (m.collected / maxBar.value) * 100)}%`,
      mln: Math.round(m.collected / 1_000_000),
      selected: m.period === period.value,
    }
  }),
)
const mlnText = (n: number) => String(Math.round(n / 1_000_000))

// Ogohlantirishlar
const person = (name: string | null) =>
  name ? shortName(name) : t('finance.network.unknownPerson')
const signed = (n: number) => (n > 0 ? `+${formatSom(n)}` : formatSom(n))
const sum = (n: number | null) => (n === null ? dash : formatSom(n))

interface AlertView {
  key: string
  tone: 'danger' | 'warning'
  title: string
  sub: string
  alert: NetworkAlert
}
const alerts = computed<AlertView[]>(() =>
  (data.value?.alerts ?? []).map((a, i) => {
    const school = a.schoolName
    const key = `${a.type}-${a.schoolId}-${a.at}-${i}`
    switch (a.type) {
      case 'open_cash_day':
        return {
          key,
          tone: 'warning',
          title: t('finance.network.alertOpenCashDay', { school }),
          sub: t('finance.network.alertOpenCashDaySub', {
            date: dayMonth(a.date),
            cashier: person(a.cashierName),
          }),
          alert: a,
        }
      case 'cash_diff':
        return {
          key,
          tone: 'warning',
          title: t(
            a.diff < 0 ? 'finance.network.alertCashShort' : 'finance.network.alertCashOver',
            {
              school,
            },
          ),
          sub: t('finance.network.alertCashDiffSub', {
            diff: signed(a.diff),
            date: dayMonth(a.date),
            cashier: person(a.cashierName),
          }),
          alert: a,
        }
      case 'big_reversal':
        return {
          key,
          tone: 'danger',
          title: t('finance.network.alertBigReversal', { school }),
          sub: t('finance.network.alertBigReversalSub', {
            sum: formatSom(a.amount),
            receipt: a.receiptNo ?? t('finance.network.noReceipt'),
            at: formatDayTimeTashkent(a.at),
            name: person(a.createdByName),
          }),
          alert: a,
        }
      default:
        return {
          key,
          tone: 'danger',
          title: t('finance.network.alertReconcile', { school }),
          sub: t('finance.network.alertReconcileSub', {
            before: sum(a.before),
            after: sum(a.after),
            at: formatDayTimeTashkent(a.at),
          }),
          alert: a,
        }
    }
  }),
)
const hasReconcile = computed(() =>
  (data.value?.alerts ?? []).some((a) => a.type === 'reconcile_fix'),
)

function openAlert(a: NetworkAlert) {
  schoolCtx.select(a.schoolId)
  if (a.type === 'reconcile_fix') {
    void router.push({ name: 'finance-overview' })
    return
  }
  const date = a.type === 'big_reversal' ? dateTashkent(a.at) : a.date
  void router.push({ name: 'finance-reports', query: { tab: 'daily', date } })
}

function rowLabel(s: NetworkSchoolRow) {
  return t('finance.network.openRow', { school: s.name })
}
</script>

<template>
  <div>
    <PageHeader :title="t('finance.network.title')" :description="t('finance.network.subtitle')">
      <template #actions>
        <BaseBadge tone="primary" class="self-center" data-testid="network-readonly">
          {{ t('finance.network.readOnly') }}
        </BaseBadge>
        <div class="w-44">
          <BaseSelect
            :model-value="period"
            :options="monthOptions"
            :searchable="false"
            :aria-label="t('finance.network.month')"
            data-testid="network-month"
            @update:model-value="setPeriod"
          />
        </div>
        <div class="w-48">
          <BaseSelect
            :model-value="String(yearStart)"
            :options="yearOptions"
            :searchable="false"
            :aria-label="t('finance.network.year')"
            data-testid="network-year"
            @update:model-value="onYear"
          />
        </div>
      </template>
    </PageHeader>

    <EmptyState v-if="error" :title="t('finance.network.loadFailed')" :description="error">
      <BaseButton data-testid="network-retry" @click="load">{{ t('common.retry') }}</BaseButton>
    </EmptyState>

    <div v-else-if="!data" class="space-y-4" role="status" data-testid="network-skeleton">
      <span class="sr-only">{{ t('common.loading') }}</span>
      <div class="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Skeleton v-for="i in 6" :key="i" class="h-20" />
      </div>
      <Skeleton class="h-56" />
      <Skeleton class="h-64" />
    </div>

    <EmptyState
      v-else-if="schools.length === 0"
      :title="t('finance.network.empty')"
      :description="t('finance.network.emptyHint')"
      data-testid="network-empty"
    />

    <div v-else class="space-y-4" :class="loading ? 'opacity-60' : ''" :aria-busy="loading">
      <div
        v-if="totals"
        class="grid grid-cols-2 overflow-hidden rounded-xl border border-border bg-surface shadow-card md:grid-cols-3 xl:grid-cols-6"
        data-testid="network-kpis"
      >
        <div class="border-b border-r border-border p-4 xl:border-b-0">
          <p class="text-xs text-fg-muted">
            {{ t('finance.network.kpiAccrual', { month: monthLower }) }}
          </p>
          <p class="mt-1 whitespace-nowrap text-lg font-semibold tabular-nums text-fg">
            {{ som(totals.accrualNet) }}
          </p>
          <p class="text-xs text-fg-muted">
            {{ t('finance.network.kpiAccrualSub', { sum: som(totals.discount) }) }}
          </p>
        </div>
        <div class="border-b border-border p-4 md:border-r xl:border-b-0">
          <p class="text-xs text-fg-muted">
            {{ t('finance.network.kpiCollected', { month: monthLower }) }}
          </p>
          <p class="mt-1 whitespace-nowrap text-lg font-semibold tabular-nums text-fg">
            {{ som(totals.netCollected) }}
          </p>
          <p class="text-xs text-fg-muted">
            <template v-if="totals.cashShare !== null">
              {{
                t('finance.network.kpiCollectedSub', {
                  cash: totals.cashShare,
                  other: 100 - totals.cashShare,
                })
              }}
            </template>
            <template v-else>{{ dash }}</template>
          </p>
        </div>
        <div class="border-b border-r border-border p-4 md:border-r-0 xl:border-b-0 xl:border-r">
          <p class="text-xs text-fg-muted">
            {{ t('finance.network.kpiRate', { month: monthLower }) }}
          </p>
          <p class="mt-1 whitespace-nowrap text-lg font-semibold tabular-nums text-fg">
            {{ formatRate(totals.collectionRate) }}
          </p>
          <p class="text-xs text-fg-muted">
            <template v-if="prevRate">
              {{ t('finance.network.kpiRatePrev', prevRate) }}
            </template>
            <template v-else>{{ dash }}</template>
          </p>
        </div>
        <div class="border-b border-border p-4 md:border-b-0 md:border-r">
          <p class="text-xs text-fg-muted">{{ t('finance.network.kpiDebt') }}</p>
          <p class="mt-1 whitespace-nowrap text-lg font-semibold tabular-nums text-fg">
            {{ som(totals.debt) }}
          </p>
          <p class="text-xs text-danger">
            {{ t('finance.network.kpiOverdue', { sum: som(totals.overdue) }) }}
          </p>
        </div>
        <div class="border-b border-r border-border p-4 md:border-b-0">
          <p class="text-xs text-fg-muted">{{ t('finance.network.kpiAdvance') }}</p>
          <p class="mt-1 whitespace-nowrap text-lg font-semibold tabular-nums text-fg">
            {{ som(totals.advance) }}
          </p>
          <p class="text-xs text-fg-muted">
            {{ t('finance.network.kpiAdvanceSub', { n: totals.advanceCount }) }}
          </p>
        </div>
        <div class="p-4 xl:border-l xl:border-border">
          <p class="text-xs" :class="totals.openCashDays > 0 ? 'text-warning' : 'text-fg-muted'">
            {{ t('finance.network.kpiOpenCash') }}
          </p>
          <p
            class="mt-1 whitespace-nowrap text-lg font-semibold tabular-nums"
            :class="totals.openCashDays > 0 ? 'text-warning' : 'text-fg'"
            data-testid="network-open-cash-total"
          >
            {{ totals.openCashDays }}
          </p>
          <p class="text-xs" :class="totals.openCashDays > 0 ? 'text-warning' : 'text-fg-muted'">
            {{ totals.openCashDays > 0 ? firstOpenCash : t('finance.network.kpiOpenCashNone') }}
          </p>
        </div>
      </div>

      <section class="overflow-hidden rounded-xl border border-border bg-surface shadow-card">
        <div
          class="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-muted/60 px-4 py-2.5"
        >
          <h2 class="text-sm font-semibold text-fg">
            {{ t('finance.network.tableTitle', { month: `${monthLower} ${period.slice(0, 4)}` }) }}
          </h2>
          <span class="text-xs text-fg-muted">{{ t('finance.network.tableNote') }}</span>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full min-w-[960px] text-left text-sm" data-testid="network-table">
            <caption class="sr-only">
              {{
                t('finance.network.tableTitle', { month: monthName })
              }}
            </caption>
            <thead>
              <tr class="border-b border-border text-xs text-fg-muted">
                <th scope="col" class="px-4 py-2 font-medium">
                  {{ t('finance.network.colSchool') }}
                </th>
                <th scope="col" class="px-3 py-2 text-right font-medium">
                  {{ t('finance.network.colAccrual') }}
                </th>
                <th scope="col" class="px-3 py-2 text-right font-medium">
                  {{ t('finance.network.colDiscount') }}
                </th>
                <th scope="col" class="px-3 py-2 text-right font-medium">
                  {{ t('finance.network.colCollected') }}
                </th>
                <th scope="col" class="px-3 py-2 font-medium">
                  {{ t('finance.network.colRate') }}
                </th>
                <th scope="col" class="px-3 py-2 text-right font-medium">
                  {{ t('finance.network.colMethods') }}
                </th>
                <th scope="col" class="px-3 py-2 text-right font-medium">
                  {{ t('finance.network.colDebt') }}
                </th>
                <th scope="col" class="px-3 py-2 text-right font-medium">
                  {{ t('finance.network.colOverdue') }}
                </th>
                <th scope="col" class="px-3 py-2 text-right font-medium">
                  {{ t('finance.network.colAdvance') }}
                </th>
                <th scope="col" class="px-3 py-2 text-center font-medium">
                  {{ t('finance.network.colOpenCash') }}
                </th>
                <th scope="col" class="w-8 px-2 py-2"><span class="sr-only">›</span></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              <tr
                v-for="s in schools"
                :key="s.schoolId"
                class="cursor-pointer hover:bg-surface-muted/50 focus-within:bg-surface-muted/50"
                :data-testid="`network-row-${s.schoolId}`"
                @click="open(s.schoolId)"
              >
                <td class="px-4 py-2.5">
                  <button
                    type="button"
                    class="rounded text-left font-medium text-fg hover:text-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
                    :aria-label="rowLabel(s)"
                  >
                    {{ s.name }}
                  </button>
                  <BaseBadge v-if="!s.enabled" class="ml-2" data-testid="network-off">
                    {{ t('finance.network.financeOff') }}
                  </BaseBadge>
                  <p class="text-xs text-fg-muted">
                    {{
                      s.enabled
                        ? t('finance.network.schoolSub', {
                            students: s.studentsCount,
                            contracts: s.activeContracts,
                          })
                        : t('finance.network.schoolSubOff', { students: s.studentsCount })
                    }}
                  </p>
                </td>
                <template v-if="s.enabled">
                  <td class="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
                    {{ som(s.accrualNet) }}
                  </td>
                  <td class="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
                    {{ som(s.discount) }}
                  </td>
                  <td class="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
                    {{ som(s.netCollected) }}
                  </td>
                  <td class="px-3 py-2.5">
                    <div class="flex items-center gap-2">
                      <div
                        class="h-1.5 w-20 overflow-hidden rounded-full bg-surface-muted"
                        aria-hidden="true"
                      >
                        <div
                          class="h-full rounded-full"
                          :class="rateTone(s.collectionRate)"
                          :style="{ width: barWidth(s.collectionRate) }"
                        />
                      </div>
                      <span class="tabular-nums">{{ formatRate(s.collectionRate) }}</span>
                    </div>
                  </td>
                  <td class="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
                    {{ cashSplit(s.cashShare) }}
                  </td>
                  <td class="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
                    {{ som(s.debt) }}
                  </td>
                  <td class="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-danger">
                    {{ som(s.overdue) }}
                  </td>
                  <td class="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
                    {{ som(s.advance) }}
                  </td>
                  <td class="px-3 py-2.5 text-center">
                    <BaseBadge v-if="s.openCashDays.count > 0" tone="warning">
                      {{ s.openCashDays.count }}
                    </BaseBadge>
                    <span v-else class="text-fg-muted">0</span>
                  </td>
                </template>
                <template v-else>
                  <td v-for="n in 9" :key="n" class="px-3 py-2.5 text-right text-fg-muted">
                    {{ dash }}
                  </td>
                </template>
                <td class="px-2 py-2.5 text-fg-muted">
                  <ChevronRight class="h-4 w-4" aria-hidden="true" />
                </td>
              </tr>
            </tbody>
            <tfoot v-if="totals">
              <tr
                class="border-t border-border bg-surface-muted/60 font-semibold"
                data-testid="network-total"
              >
                <th scope="row" class="px-4 py-2.5 text-left font-semibold">
                  {{ t('finance.network.total', { n: activeSchools }) }}
                </th>
                <td class="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
                  {{ som(totals.accrualNet) }}
                </td>
                <td class="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
                  {{ som(totals.discount) }}
                </td>
                <td class="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
                  {{ som(totals.netCollected) }}
                </td>
                <td class="px-3 py-2.5">
                  <div class="flex items-center gap-2">
                    <div
                      class="h-1.5 w-20 overflow-hidden rounded-full bg-surface-muted"
                      aria-hidden="true"
                    >
                      <div
                        class="h-full rounded-full"
                        :class="rateTone(totals.collectionRate)"
                        :style="{ width: barWidth(totals.collectionRate) }"
                      />
                    </div>
                    <span class="tabular-nums">{{ formatRate(totals.collectionRate) }}</span>
                  </div>
                </td>
                <td class="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
                  {{ cashSplit(totals.cashShare) }}
                </td>
                <td class="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
                  {{ som(totals.debt) }}
                </td>
                <td class="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-danger">
                  {{ som(totals.overdue) }}
                </td>
                <td class="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
                  {{ som(totals.advance) }}
                </td>
                <td class="px-3 py-2.5 text-center">
                  <BaseBadge v-if="totals.openCashDays > 0" tone="warning">{{
                    totals.openCashDays
                  }}</BaseBadge>
                  <span v-else class="text-fg-muted">0</span>
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
        <p class="border-t border-border px-4 py-2 text-xs text-fg-muted">
          {{ t('finance.network.rowHint') }}
        </p>
      </section>

      <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-start">
        <section class="overflow-hidden rounded-xl border border-border bg-surface shadow-card">
          <div
            class="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-muted/60 px-4 py-2.5"
          >
            <h2 class="text-sm font-semibold text-fg">{{ t('finance.network.chartTitle') }}</h2>
            <div class="flex gap-4 text-xs text-fg-muted">
              <span class="inline-flex items-center gap-1.5">
                <i class="h-2.5 w-2.5 rounded-sm bg-primary-600/25" aria-hidden="true" />
                {{ t('finance.network.legendCharged') }}
              </span>
              <span class="inline-flex items-center gap-1.5">
                <i class="h-2.5 w-2.5 rounded-sm bg-primary-600" aria-hidden="true" />
                {{ t('finance.network.legendCollected') }}
              </span>
            </div>
          </div>
          <ul
            class="grid grid-cols-12 gap-1 px-3 pb-2 pt-4 sm:gap-2 sm:px-4"
            data-testid="network-chart"
          >
            <li v-for="m in chartMonths" :key="m.period" class="min-w-0">
              <button
                type="button"
                class="flex w-full flex-col items-center rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
                :aria-label="t('finance.network.chartPick', { month: monthLabel(m.period) })"
                :aria-pressed="m.selected"
                :title="
                  m.future
                    ? undefined
                    : t('finance.network.chartBar', {
                        month: monthLabel(m.period),
                        charged: mlnText(m.charged),
                        collected: mlnText(m.collected),
                      })
                "
                :data-testid="`network-bar-${m.period}`"
                @click="setPeriod(m.period)"
              >
                <span
                  class="h-4 text-[11px] tabular-nums"
                  :class="m.selected ? 'font-semibold text-primary-700' : 'text-fg-muted'"
                >
                  {{ m.future ? '' : m.mln }}
                </span>
                <span
                  class="flex h-36 w-full items-end justify-center gap-0.5 border-b border-border"
                  aria-hidden="true"
                >
                  <span
                    v-if="!m.future"
                    class="w-1/2 max-w-3.5 rounded-t bg-primary-600/25"
                    :style="{ height: m.hCharged }"
                  />
                  <span
                    v-if="!m.future"
                    class="w-1/2 max-w-3.5 rounded-t bg-primary-600"
                    :style="{ height: m.hCollected }"
                  />
                </span>
                <span
                  class="mt-1 text-xs"
                  :class="m.selected ? 'font-semibold text-fg' : 'text-fg-muted'"
                >
                  {{ monthShort(m.period) }}
                </span>
              </button>
            </li>
          </ul>
          <p class="border-t border-border px-4 py-2 text-xs text-fg-muted">
            {{ t('finance.network.chartNote') }}
          </p>
        </section>

        <section
          class="overflow-hidden rounded-xl border border-border bg-surface shadow-card"
          aria-labelledby="network-alerts-title"
        >
          <div
            class="flex items-center justify-between gap-2 border-b border-border bg-surface-muted/60 px-4 py-2.5"
          >
            <h2 id="network-alerts-title" class="text-sm font-semibold text-fg">
              {{ t('finance.network.alertsTitle') }}
            </h2>
            <BaseBadge v-if="alerts.length > 0" tone="warning" data-testid="network-alerts-count">
              {{ alerts.length }}
            </BaseBadge>
          </div>
          <p v-if="alerts.length === 0" class="px-4 py-3 text-sm text-fg-muted">
            {{ t('finance.network.alertsNone') }}
          </p>
          <ul v-else class="divide-y divide-border" data-testid="network-alerts">
            <li v-for="a in alerts" :key="a.key">
              <button
                type="button"
                class="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-surface-muted/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
                @click="openAlert(a.alert)"
              >
                <i
                  class="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                  :class="a.tone === 'danger' ? 'bg-danger' : 'bg-warning'"
                  aria-hidden="true"
                />
                <span class="min-w-0 flex-1">
                  <span class="block text-sm font-medium text-fg">{{ a.title }}</span>
                  <span class="block text-xs text-fg-muted">{{ a.sub }}</span>
                </span>
                <ChevronRight class="mt-0.5 h-4 w-4 shrink-0 text-fg-muted" aria-hidden="true" />
              </button>
            </li>
          </ul>
          <p
            v-if="!hasReconcile"
            class="mx-4 mb-3 mt-3 rounded-lg bg-success-soft px-3 py-2 text-sm text-success"
            role="status"
            data-testid="network-reconcile-ok"
          >
            {{ t('finance.network.reconcileOk') }}
          </p>
          <p class="border-t border-border px-4 py-2 text-xs text-fg-muted">
            {{ t('finance.network.alertsNote') }}
          </p>
        </section>
      </div>
    </div>
  </div>
</template>
