<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { financeApi, type FinanceOverview } from '@/api/finance.api'
import FinanceNotices from '@/components/finance/FinanceNotices.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFinanceAccess } from '@/composables/useFinanceAccess'
import { useAcademicYearLookup } from '@/composables/useLookups'
import { formatRate } from '@/utils/debtors'
import { monthFull, monthShort, formatDayTimeTashkent } from '@/utils/financeFormat'
import { financeErrorMessage } from '@/utils/financeErrors'
import { formatSom } from '@/utils/money'

const { t } = useI18n()
const router = useRouter()
const access = useFinanceAccess()
const years = useAcademicYearLookup()

const yearId = ref('')
const data = ref<FinanceOverview | null>(null)
const loading = ref(false)
const error = ref('')
let seq = 0

async function load() {
  if (access.needsSchool.value) return
  const cur = ++seq
  loading.value = true
  error.value = ''
  try {
    const res = await financeApi.overview(yearId.value || undefined)
    if (cur !== seq) return
    data.value = res
    if (!yearId.value) yearId.value = res.academicYearId
  } catch (e) {
    if (cur !== seq) return
    error.value = financeErrorMessage(e, t)
    data.value = null
  } finally {
    if (cur === seq) loading.value = false
  }
}

onMounted(() => {
  void years.load()
  void load()
})
watch(
  () => access.needsSchool.value,
  (n) => {
    if (!n) {
      void years.load()
      void load()
    }
  },
)
function onYear(v: string | null) {
  yearId.value = v ?? ''
  void load()
}

const yearOptions = computed(() => years.items.value.map((y) => ({ value: y.id, label: y.name })))
const totals = computed(() => data.value?.totals ?? null)
const rate = computed(() => formatRate(totals.value?.collectionRate))
const curMonth = computed(() => {
  const m = data.value ? monthFull(data.value.current.period) : ''
  return m ? m.charAt(0).toUpperCase() + m.slice(1) : ''
})
/** Joriy oyda tushgan / hisoblangan, foizda (hisoblangan 0 bo'lsa "—") */
const curPct = computed(() => {
  const c = data.value?.current
  return c && c.charged > 0 ? formatRate((c.collected / c.charged) * 100) : '—'
})

const maxBar = computed(() =>
  Math.max(1, ...(data.value?.months ?? []).flatMap((m) => [m.charged, m.collected])),
)
const pct = (n: number) => `${Math.max(0, Math.min(100, (n / maxBar.value) * 100))}%`
const mln = (n: number) => (n / 1_000_000).toFixed(1).replace('.', ',')

const METHOD_SHADES = ['bg-primary-600', 'bg-primary-600/55', 'bg-primary-600/25']
const methods = computed(() => {
  const list = (data.value?.methods ?? []).filter((m) => m.amount > 0)
  const sum = list.reduce((s, m) => s + m.amount, 0)
  return list.map((m, i) => ({
    ...m,
    share: sum > 0 ? Math.round((m.amount / sum) * 100) : 0,
    width: sum > 0 ? `${(m.amount / sum) * 100}%` : '0%',
    shade: METHOD_SHADES[Math.min(i, METHOD_SHADES.length - 1)],
  }))
})

function actionLabel(r: FinanceOverview['recent'][number]): string {
  return [
    t(`finance.types.${r.type}`),
    r.method ? t(`finance.methods.${r.method}`).toLowerCase() : '',
    r.receiptNo ?? '',
  ]
    .filter(Boolean)
    .join(' · ')
}
/** Jurnal belgisi: manfiy (to'lov, chegirma) — tushum "+" yashil; musbat (storno, qaytarish) — "−" */
function signed(n: number): string {
  if (n === 0) return '0'
  return `${n < 0 ? '+' : '−'}${formatSom(Math.abs(n))}`
}
</script>

<template>
  <div>
    <PageHeader :title="t('finance.overview.title')">
      <template #actions>
        <div class="w-44">
          <BaseSelect
            :model-value="yearId"
            :options="yearOptions"
            :placeholder="t('finance.overview.year')"
            :aria-label="t('finance.overview.year')"
            data-testid="overview-year"
            @update:model-value="onYear"
          />
        </div>
        <BaseButton
          v-if="access.canCash.value"
          data-testid="overview-pay"
          @click="router.push({ name: 'finance-cash' })"
        >
          {{ t('finance.overview.receivePayment') }}
        </BaseButton>
      </template>
    </PageHeader>

    <FinanceNotices />

    <template v-if="!access.needsSchool.value">
      <EmptyState v-if="error" :title="t('finance.overview.loadFailed')" :description="error" />
      <div v-else-if="!data" class="text-sm text-fg-muted" role="status">
        {{ t('common.loading') }}
      </div>
      <div v-else class="space-y-4" :class="loading ? 'opacity-60' : ''">
        <p class="text-sm text-fg-muted" data-testid="overview-rate">
          {{ t('finance.overview.yearRate') }}
          <b class="text-fg">{{ rate }}</b>
        </p>

        <div
          class="grid grid-cols-2 divide-x divide-border overflow-hidden rounded-xl border border-border bg-surface shadow-card lg:grid-cols-4"
        >
          <div class="p-4">
            <p class="text-xs text-fg-muted">
              {{ t('finance.overview.kpiCharged', { month: curMonth }) }}
            </p>
            <p class="mt-1 whitespace-nowrap text-lg font-semibold tabular-nums text-fg">
              {{ formatSom(data.current.charged) }}
            </p>
            <p class="text-xs text-fg-muted">
              {{ t('finance.overview.kpiChargedSub', { n: data.totals.activeContracts }) }}
            </p>
          </div>
          <div class="p-4">
            <p class="text-xs text-fg-muted">
              {{ t('finance.overview.kpiCollected', { month: curMonth }) }}
            </p>
            <p class="mt-1 whitespace-nowrap text-lg font-semibold tabular-nums text-fg">
              {{ formatSom(data.current.collected) }}
            </p>
            <p class="text-xs text-fg-muted" data-testid="overview-cur-pct">
              {{ t('finance.overview.kpiCollectedSub', { pct: curPct }) }}
            </p>
          </div>
          <div class="border-t border-border p-4 lg:border-t-0">
            <p class="text-xs text-fg-muted">{{ t('finance.overview.kpiDebt') }}</p>
            <p class="mt-1 whitespace-nowrap text-lg font-semibold tabular-nums text-danger">
              {{ formatSom(data.totals.debt) }}
            </p>
            <p class="text-xs text-fg-muted">
              <RouterLink
                :to="{ name: 'finance-debtors' }"
                class="font-medium text-primary-700 hover:underline"
                data-testid="overview-debtors-link"
              >
                {{ t('finance.overview.kpiDebtSub', { n: data.totals.debtorsCount }) }}
              </RouterLink>
              ·
              {{ t('finance.overview.kpiOverdue', { sum: formatSom(data.totals.overdue) }) }}
            </p>
          </div>
          <div class="border-t border-border p-4 lg:border-t-0">
            <p class="text-xs text-fg-muted">{{ t('finance.overview.kpiAdvance') }}</p>
            <p class="mt-1 whitespace-nowrap text-lg font-semibold tabular-nums text-success">
              {{ formatSom(data.totals.advance) }}
            </p>
            <p class="text-xs text-fg-muted">
              {{ t('finance.overview.kpiAdvanceSub', { n: data.totals.advanceCount }) }}
            </p>
          </div>
        </div>

        <div class="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
          <section class="overflow-hidden rounded-xl border border-border bg-surface shadow-card">
            <div
              class="flex items-center justify-between gap-2 border-b border-border bg-surface-muted/60 px-4 py-2.5"
            >
              <h2 class="text-sm font-semibold text-fg">{{ t('finance.overview.monthsTitle') }}</h2>
              <span class="text-xs text-fg-muted">{{ t('finance.overview.monthsUnit') }}</span>
            </div>
            <p v-if="data.months.length === 0" class="p-4 text-sm text-fg-muted">
              {{ t('finance.overview.monthsEmpty') }}
            </p>
            <ul v-else class="grid gap-2 p-4" data-testid="overview-months">
              <li
                v-for="m in data.months"
                :key="m.period"
                class="grid grid-cols-[3rem_minmax(0,1fr)] items-center gap-x-3 gap-y-0.5 text-sm sm:grid-cols-[3rem_minmax(0,1fr)_8rem]"
              >
                <span class="text-fg">{{ monthShort(m.period) }}</span>
                <div
                  class="relative h-3.5 overflow-hidden rounded bg-surface-muted"
                  aria-hidden="true"
                >
                  <span
                    class="absolute inset-y-0 left-0 rounded bg-primary-600/20"
                    :style="{ width: pct(m.charged) }"
                  />
                  <span
                    class="absolute inset-y-[3px] left-0 rounded bg-primary-600"
                    :style="{ width: pct(m.collected) }"
                  />
                </div>
                <span
                  class="col-start-2 text-xs tabular-nums text-fg-muted sm:col-start-auto sm:text-right sm:text-sm"
                >
                  {{ mln(m.collected) }} / {{ mln(m.charged) }}
                </span>
              </li>
            </ul>
            <div class="flex flex-wrap gap-x-4 gap-y-1 px-4 pb-3 text-xs text-fg-muted">
              <span class="inline-flex items-center gap-1.5">
                <i class="h-2.5 w-2.5 rounded-sm bg-primary-600/20" aria-hidden="true" />
                {{ t('finance.overview.legendCharged') }}
              </span>
              <span class="inline-flex items-center gap-1.5">
                <i class="h-2.5 w-2.5 rounded-sm bg-primary-600" aria-hidden="true" />
                {{ t('finance.overview.legendCollected') }}
              </span>
            </div>
            <p class="border-t border-border px-4 py-2 text-xs text-fg-muted">
              {{ t('finance.overview.monthsNote') }}
            </p>
          </section>

          <section class="overflow-hidden rounded-xl border border-border bg-surface shadow-card">
            <div
              class="flex items-center justify-between gap-2 border-b border-border bg-surface-muted/60 px-4 py-2.5"
            >
              <h2 class="text-sm font-semibold text-fg">
                {{ t('finance.overview.methodsTitle') }}
              </h2>
              <span class="text-xs text-fg-muted">{{ t('finance.overview.methodsSub') }}</span>
            </div>
            <p v-if="methods.length === 0" class="p-4 text-sm text-fg-muted">
              {{ t('finance.overview.methodsEmpty') }}
            </p>
            <template v-else>
              <div class="mx-4 mt-3 flex h-2.5 overflow-hidden rounded-full" aria-hidden="true">
                <span
                  v-for="m in methods"
                  :key="m.method"
                  class="block h-full"
                  :class="m.shade"
                  :style="{ width: m.width }"
                />
              </div>
              <ul class="py-2" data-testid="overview-methods">
                <li
                  v-for="m in methods"
                  :key="m.method"
                  class="flex items-center justify-between gap-2 px-4 py-1.5 text-sm"
                >
                  <span class="inline-flex items-center gap-2 text-fg">
                    <i class="h-2.5 w-2.5 rounded-sm" :class="m.shade" aria-hidden="true" />
                    {{ t(`finance.methods.${m.method}`) }}
                  </span>
                  <span class="whitespace-nowrap tabular-nums text-fg-muted">
                    {{ mln(m.amount) }} mln · <b class="text-fg">{{ m.share }}%</b>
                  </span>
                </li>
              </ul>
            </template>
            <p class="border-t border-border px-4 py-2 text-xs text-fg-muted">
              {{ t('finance.overview.methodsNote') }}
            </p>
          </section>
        </div>

        <section class="overflow-hidden rounded-xl border border-border bg-surface shadow-card">
          <div
            class="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-muted/60 px-4 py-2.5"
          >
            <h2 class="text-sm font-semibold text-fg">{{ t('finance.overview.recentTitle') }}</h2>
            <span class="text-xs text-fg-muted">{{ t('finance.overview.recentSub') }}</span>
          </div>
          <p v-if="data.recent.length === 0" class="p-4 text-sm text-fg-muted">
            {{ t('finance.overview.recentEmpty') }}
          </p>
          <div v-else class="overflow-x-auto">
            <table class="w-full text-left text-sm" data-testid="overview-recent">
              <caption class="sr-only">
                {{
                  t('finance.overview.recentTitle')
                }}
              </caption>
              <thead>
                <tr class="border-b border-border text-xs text-fg-muted">
                  <th scope="col" class="whitespace-nowrap px-4 py-2 font-medium">
                    {{ t('finance.overview.colTime') }}
                  </th>
                  <th scope="col" class="px-4 py-2 font-medium">
                    {{ t('finance.overview.colStudent') }}
                  </th>
                  <th scope="col" class="px-4 py-2 font-medium">
                    {{ t('finance.overview.colAction') }}
                  </th>
                  <th scope="col" class="hidden px-4 py-2 font-medium md:table-cell">
                    {{ t('finance.overview.colBy') }}
                  </th>
                  <th scope="col" class="px-4 py-2 text-right font-medium">
                    {{ t('finance.overview.colAmount') }}
                  </th>
                </tr>
              </thead>
              <tbody class="divide-y divide-border">
                <tr v-for="r in data.recent" :key="r.id" class="hover:bg-surface-muted/50">
                  <td class="whitespace-nowrap px-4 py-2 text-fg-muted">
                    {{ formatDayTimeTashkent(r.createdAt) }}
                  </td>
                  <td class="px-4 py-2">
                    <RouterLink
                      :to="{ name: 'finance-student', params: { id: r.studentId } }"
                      class="font-medium text-fg hover:text-primary-700 hover:underline"
                      data-testid="recent-link"
                    >
                      {{ r.studentName }}
                    </RouterLink>
                    <span v-if="r.className" class="ml-1 text-xs text-fg-muted">
                      {{ r.className }}
                    </span>
                  </td>
                  <td class="px-4 py-2">
                    {{ actionLabel(r) }}
                    <span
                      v-if="r.reversed"
                      class="ml-1 inline-flex rounded-full border border-border bg-surface-muted px-2 py-0.5 text-xs font-medium text-fg-muted"
                      data-testid="reversed-badge"
                    >
                      {{ t('finance.overview.reversedBadge') }}
                    </span>
                    <span
                      v-else-if="r.note"
                      class="ml-1 inline-flex rounded-full border border-border bg-surface-muted px-2 py-0.5 text-xs font-medium text-fg-muted"
                    >
                      {{ r.note }}
                    </span>
                  </td>
                  <td class="hidden px-4 py-2 text-fg-muted md:table-cell">
                    {{ r.createdByName ?? '—' }}
                  </td>
                  <td
                    class="whitespace-nowrap px-4 py-2 text-right tabular-nums"
                    :class="
                      r.amount < 0 ? 'text-success' : r.amount > 0 ? 'text-danger' : 'text-fg'
                    "
                  >
                    {{ signed(r.amount) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </template>
  </div>
</template>
