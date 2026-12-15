<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { ChevronRight } from 'lucide-vue-next'
import {
  leadReportsApi,
  type LeadNetworkReport,
  type NetworkSchoolRow,
} from '@/api/leadReports.api'
import LeadPeriodFilter from '@/components/leads/report/LeadPeriodFilter.vue'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { useSchoolContextStore } from '@/stores/school-context'
import { detailedErrorMessage } from '@/utils/errors'
import {
  barWidth,
  fulfilmentTone,
  pctText,
  resolvePeriod,
  type ReportPeriodKey,
} from '@/utils/leadReport'
import { formatSom } from '@/utils/money'

/** Superadmin: barcha maktablar qabul ko'rsatkichlari (maktab tanlanmagan holat). */
const { t } = useI18n()
const router = useRouter()
const schoolCtx = useSchoolContextStore()

const periodKey = ref<ReportPeriodKey>('90')
const customFrom = ref('')
const customTo = ref('')
const data = ref<LeadNetworkReport | null>(null)
const loading = ref(false)
const error = ref('')
let seq = 0

const period = computed(() =>
  resolvePeriod({ key: periodKey.value, customFrom: customFrom.value, customTo: customTo.value }),
)
const periodError = computed(() => (period.value.ok ? null : period.value.error))

async function load() {
  const p = period.value
  if (!p.ok) {
    data.value = null
    return
  }
  const cur = ++seq
  loading.value = true
  error.value = ''
  try {
    const res = await leadReportsApi.network({ from: p.from, to: p.to })
    if (cur !== seq) return
    data.value = res
  } catch (e) {
    if (cur !== seq) return
    error.value = detailedErrorMessage(e, t)
    data.value = null
  } finally {
    if (cur === seq) loading.value = false
  }
}
onMounted(load)
watch(
  () => JSON.stringify(period.value),
  () => void load(),
)

const schools = computed(() => data.value?.schools ?? [])
const dash = '—'
const som = (v: number | null) => (v === null ? dash : formatSom(v))
const cnt = (v: number | null) => (v === null ? dash : String(v))

/** Maktabni tanlab, uning hisobotiga o'tadi */
function open(s: NetworkSchoolRow) {
  if (!s.leadsEnabled) return
  schoolCtx.select(s.schoolId)
  void router.push({ name: 'lead-report' })
}
</script>

<template>
  <div>
    <PageHeader :title="t('leads.network.title')" :description="t('leads.network.subtitle')" />
    <div class="mb-3 flex flex-wrap items-end gap-2" data-testid="network-filters">
      <LeadPeriodFilter
        v-model:preset="periodKey"
        v-model:from="customFrom"
        v-model:to="customTo"
        :with-year="false"
        :error="periodError"
      />
    </div>
    <p class="mb-4 text-[13px] text-fg-muted" data-testid="network-hint">
      {{ t('leads.network.hint') }}
    </p>

    <div v-if="loading && !data" class="space-y-2" aria-busy="true" data-testid="network-loading">
      <Skeleton class="h-12 w-full" /><Skeleton class="h-12 w-full" />
    </div>
    <div
      v-else-if="error"
      class="rounded-xl border border-danger/40 bg-surface p-6 text-center"
      role="alert"
      data-testid="network-error"
    >
      <p class="text-sm text-danger">{{ error }}</p>
      <BaseButton class="mt-3" variant="secondary" @click="load">{{
        t('common.retry')
      }}</BaseButton>
    </div>
    <p
      v-else-if="schools.length === 0"
      class="rounded-xl border border-border bg-surface p-6 text-center text-sm text-fg-muted"
      data-testid="network-empty"
    >
      {{ t('leads.network.empty') }}
    </p>
    <div
      v-else
      class="overflow-x-auto rounded-xl border border-border bg-surface"
      :class="loading ? 'opacity-60' : ''"
    >
      <table class="w-full min-w-[820px] text-sm">
        <thead>
          <tr class="border-b border-border text-left text-[13px] text-fg-muted">
            <th scope="col" class="px-4 py-2 font-medium">{{ t('leads.network.school') }}</th>
            <th scope="col" class="px-3 py-2 text-right font-medium">
              {{ t('leads.network.leads') }}
            </th>
            <th scope="col" class="px-3 py-2 text-right font-medium">
              {{ t('leads.network.won') }}
            </th>
            <th scope="col" class="px-3 py-2 text-right font-medium">
              {{ t('leads.network.conversion') }}
            </th>
            <th scope="col" class="px-3 py-2 font-medium">{{ t('leads.network.plan') }}</th>
            <th scope="col" class="px-3 py-2 text-right font-medium">
              {{ t('leads.network.cost') }}
            </th>
            <th scope="col" class="px-3 py-2 text-right font-medium">
              {{ t('leads.network.perStudent') }}
            </th>
            <th scope="col" class="w-8 px-2 py-2"><span class="sr-only">›</span></th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border">
          <tr v-for="s in schools" :key="s.schoolId" :data-testid="`network-row-${s.schoolId}`">
            <td class="px-4 py-2.5">
              <button
                v-if="s.leadsEnabled"
                type="button"
                class="rounded text-left font-medium text-fg hover:text-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
                :aria-label="t('leads.network.open', { name: s.name })"
                @click="open(s)"
              >
                {{ s.name }}
              </button>
              <span v-else class="font-medium text-fg-muted">{{ s.name }}</span>
              <BaseBadge v-if="!s.leadsEnabled" class="ml-2" data-testid="network-off">
                {{ t('leads.network.off') }}
              </BaseBadge>
              <p v-if="s.academicYear" class="text-[13px] text-fg-muted">{{ s.academicYear }}</p>
            </td>
            <td class="px-3 py-2.5 text-right tabular-nums">{{ cnt(s.leads) }}</td>
            <td class="px-3 py-2.5 text-right tabular-nums">{{ cnt(s.won) }}</td>
            <td class="px-3 py-2.5 text-right tabular-nums">{{ pctText(s.conversionPercent) }}</td>
            <td class="px-3 py-2.5">
              <template v-if="s.leadsEnabled">
                <div class="flex items-center gap-2">
                  <div
                    class="h-1.5 w-20 overflow-hidden rounded-full bg-surface-muted"
                    aria-hidden="true"
                  >
                    <div
                      class="h-full rounded-full"
                      :class="fulfilmentTone(s.fulfilmentPercent)"
                      :style="{ width: barWidth(s.fulfilmentPercent) }"
                    />
                  </div>
                  <span class="tabular-nums"
                    >{{ s.admittedTotal ?? 0 }} / {{ s.targetTotal ?? 0 }} ·
                    {{ pctText(s.fulfilmentPercent) }}</span
                  >
                </div>
              </template>
              <span v-else>{{ dash }}</span>
            </td>
            <td class="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">{{ som(s.cost) }}</td>
            <td class="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
              {{ som(s.costPerStudent) }}
            </td>
            <td class="px-2 py-2.5 text-fg-muted">
              <ChevronRight v-if="s.leadsEnabled" class="h-4 w-4" aria-hidden="true" />
            </td>
          </tr>
        </tbody>
        <tfoot v-if="data">
          <tr class="border-t border-border font-semibold" data-testid="network-total">
            <th scope="row" class="px-4 py-2.5 text-left">{{ t('leads.network.total') }}</th>
            <td class="px-3 py-2.5 text-right tabular-nums">{{ cnt(data.total.leads) }}</td>
            <td class="px-3 py-2.5 text-right tabular-nums">{{ cnt(data.total.won) }}</td>
            <td class="px-3 py-2.5 text-right tabular-nums">
              {{ pctText(data.total.conversionPercent) }}
            </td>
            <td class="px-3 py-2.5 tabular-nums">
              {{ data.total.admittedTotal ?? 0 }} / {{ data.total.targetTotal ?? 0 }} ·
              {{ pctText(data.total.fulfilmentPercent) }}
            </td>
            <td class="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
              {{ som(data.total.cost) }}
            </td>
            <td class="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
              {{ som(data.total.costPerStudent) }}
            </td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  </div>
</template>
