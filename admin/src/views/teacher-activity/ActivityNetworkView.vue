<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { ChevronRight } from 'lucide-vue-next'
import { teacherActivityApi, type ActivityNetworkReport } from '@/api/teacherActivity.api'
import PeriodControls from '@/components/teacherActivity/PeriodControls.vue'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { useActivityPeriod } from '@/composables/useActivityPeriod'
import { useSchoolContextStore } from '@/stores/school-context'
import { formatDayTimeTashkent } from '@/utils/financeFormat'
import {
  DEFAULT_MIN_GRADED_PCT,
  activityErrorMessage,
  lateText,
  pctText,
  rangeLabel,
} from '@/utils/teacherActivity'

const { t } = useI18n()
const router = useRouter()
const schoolCtx = useSchoolContextStore()

const data = ref<ActivityNetworkReport | null>(null)
const loading = ref(false)
const error = ref('')
let seq = 0

async function load() {
  const cur = ++seq
  loading.value = true
  error.value = ''
  try {
    const res = await teacherActivityApi.network(range.value)
    if (cur !== seq) return
    data.value = res
  } catch (e) {
    if (cur !== seq) return
    error.value = activityErrorMessage(e, t)
    data.value = null
  } finally {
    if (cur === seq) loading.value = false
  }
}

const { period, from, to, range, setPeriod, setFrom, setTo } = useActivityPeriod(
  'lastWeek',
  () => void load(),
)
onMounted(load)

const schools = computed(() => data.value?.schools ?? [])
const totals = computed(() => data.value?.totals ?? null)
const lowSchools = computed(
  () =>
    schools.value.filter((s) => s.gradedPct !== null && s.gradedPct < DEFAULT_MIN_GRADED_PCT)
      .length,
)

/** Maktabni tanlab (kontekst) o'sha maktabning faollik sahifasiga o'tadi */
function open(schoolId: string) {
  schoolCtx.select(schoolId)
  void router.push({ name: 'teacher-activity' })
}
const barTone = (v: number | null) =>
  v === null ? 'bg-border' : v >= DEFAULT_MIN_GRADED_PCT ? 'bg-success' : 'bg-danger'
const barWidth = (v: number | null) => `${Math.max(0, Math.min(100, v ?? 0))}%`
</script>

<template>
  <div>
    <PageHeader
      :title="t('teacherActivity.network.title')"
      :description="t('teacherActivity.network.subtitle')"
    />

    <div class="mb-4">
      <PeriodControls
        :period="period"
        :from="from"
        :to="to"
        @update:period="setPeriod"
        @update:from="setFrom"
        @update:to="setTo"
      />
    </div>

    <EmptyState v-if="error" :title="t('teacherActivity.loadFailed')" :description="error">
      <BaseButton data-testid="network-retry" @click="load">{{ t('common.retry') }}</BaseButton>
    </EmptyState>

    <div v-else-if="!data" class="space-y-4" role="status" data-testid="network-skeleton">
      <span class="sr-only">{{ t('common.loading') }}</span>
      <div class="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Skeleton v-for="i in 4" :key="i" class="h-20" />
      </div>
      <Skeleton class="h-64" />
    </div>

    <EmptyState
      v-else-if="schools.length === 0"
      :title="t('teacherActivity.network.empty')"
      data-testid="network-empty"
    />

    <div v-else class="space-y-4" :class="loading ? 'opacity-60' : ''" :aria-busy="loading">
      <div v-if="totals" class="grid grid-cols-2 gap-3 xl:grid-cols-4" data-testid="network-kpis">
        <div class="rounded-xl border border-border bg-surface p-4 shadow-card">
          <p class="text-xs text-fg-muted">{{ t('teacherActivity.network.kpiSchools') }}</p>
          <p class="mt-1 text-2xl font-bold tabular-nums text-fg" data-testid="kpi-schools">
            {{ totals.schools }}
          </p>
          <p class="mt-0.5 text-xs text-fg-muted">
            {{ t('teacherActivity.network.kpiTeachers', { n: totals.teachers }) }}
          </p>
        </div>
        <div class="rounded-xl border border-border bg-surface p-4 shadow-card">
          <p class="text-xs text-fg-muted">{{ t('teacherActivity.metric.name') }}</p>
          <p class="mt-1 text-2xl font-bold tabular-nums text-fg" data-testid="kpi-graded">
            {{ pctText(totals.gradedPct) }}
          </p>
          <p class="mt-0.5 text-xs text-fg-muted">{{ rangeLabel(data.from, data.to) }}</p>
        </div>
        <div class="rounded-xl border border-border bg-surface p-4 shadow-card">
          <p class="text-xs text-fg-muted">{{ t('teacherActivity.network.kpiLowSchools') }}</p>
          <p class="mt-1 text-2xl font-bold tabular-nums text-danger" data-testid="kpi-low">
            {{ lowSchools }}
          </p>
          <p class="mt-0.5 text-xs text-fg-muted">
            {{ t('teacherActivity.network.kpiBelow', { n: DEFAULT_MIN_GRADED_PCT }) }}
          </p>
        </div>
        <div class="rounded-xl border border-border bg-surface p-4 shadow-card">
          <p class="text-xs text-fg-muted">{{ t('teacherActivity.kpi.noTimetable') }}</p>
          <p class="mt-1 text-2xl font-bold tabular-nums text-warning" data-testid="kpi-nott">
            {{ totals.noTimetableTeachers }}
          </p>
          <p class="mt-0.5 text-xs text-fg-muted">{{ t('teacherActivity.kpi.noPct') }}</p>
        </div>
      </div>

      <section class="overflow-hidden rounded-xl border border-border bg-surface shadow-card">
        <div class="overflow-x-auto">
          <table class="w-full min-w-[900px] text-left text-sm" data-testid="network-table">
            <caption class="sr-only">
              {{
                t('teacherActivity.network.title')
              }}
            </caption>
            <thead>
              <tr class="border-b border-border text-xs text-fg-muted">
                <th scope="col" class="px-4 py-2 font-medium">
                  {{ t('teacherActivity.network.colSchool') }}
                </th>
                <th scope="col" class="px-3 py-2 text-right font-medium">
                  {{ t('teacherActivity.network.colTeachers') }}
                </th>
                <th scope="col" class="px-3 py-2 font-medium">
                  {{ t('teacherActivity.metric.short') }}
                </th>
                <th scope="col" class="px-3 py-2 text-right font-medium">
                  {{ t('teacherActivity.col.attendance') }}
                </th>
                <th scope="col" class="px-3 py-2 text-right font-medium">
                  {{ t('teacherActivity.col.late') }}
                </th>
                <th scope="col" class="px-3 py-2 text-right font-medium">
                  {{ t('teacherActivity.kpi.noTimetable') }}
                </th>
                <th scope="col" class="px-3 py-2 text-right font-medium">
                  {{ t('teacherActivity.status.low') }}
                </th>
                <th scope="col" class="px-3 py-2 font-medium">
                  {{ t('teacherActivity.network.colComputed') }}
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
                    :aria-label="t('teacherActivity.network.openRow', { school: s.name })"
                    @click.stop="open(s.schoolId)"
                  >
                    {{ s.name }}
                  </button>
                  <BaseBadge v-if="!s.isActive" class="ml-2">{{ t('common.inactive') }}</BaseBadge>
                </td>
                <td class="px-3 py-2.5 text-right tabular-nums">
                  {{ s.teachersWithData }} / {{ s.teachers }}
                </td>
                <td class="px-3 py-2.5">
                  <div v-if="s.gradedPct !== null" class="flex items-center gap-2">
                    <div
                      class="h-1.5 w-20 overflow-hidden rounded-full bg-surface-muted"
                      aria-hidden="true"
                    >
                      <div
                        class="h-full rounded-full"
                        :class="barTone(s.gradedPct)"
                        :style="{ width: barWidth(s.gradedPct) }"
                      />
                    </div>
                    <span class="w-10 tabular-nums">{{ pctText(s.gradedPct) }}</span>
                  </div>
                  <span v-else class="text-fg-muted">—</span>
                </td>
                <td class="px-3 py-2.5 text-right tabular-nums">
                  {{ s.attendanceMode === 'lesson' ? pctText(s.attendedPct) : '—' }}
                </td>
                <td class="px-3 py-2.5 text-right tabular-nums">
                  {{ lateText(s.avgLateDays, t('teacherActivity.unit.day')) }}
                </td>
                <td
                  class="px-3 py-2.5 text-right tabular-nums"
                  :class="s.noTimetableTeachers ? 'text-warning' : ''"
                >
                  {{ s.noTimetableTeachers }}
                </td>
                <td class="px-3 py-2.5 text-right tabular-nums">{{ s.lowDataTeachers }}</td>
                <td class="px-3 py-2.5 text-fg-muted">
                  {{ s.lastComputedAt ? formatDayTimeTashkent(s.lastComputedAt) : '—' }}
                </td>
                <td class="px-2 py-2.5 text-fg-muted">
                  <ChevronRight class="h-4 w-4" aria-hidden="true" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="border-t border-border px-4 py-2 text-xs text-fg-muted">
          {{ t('teacherActivity.network.note') }}
          <span v-if="data.lastRun?.finishedAt">
            ·
            {{
              t('teacherActivity.lastRun', { at: formatDayTimeTashkent(data.lastRun.finishedAt) })
            }}
          </span>
        </p>
      </section>
    </div>
  </div>
</template>
