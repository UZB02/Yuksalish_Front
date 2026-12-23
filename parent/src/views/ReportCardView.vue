<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import PageHead from '@/components/PageHead.vue'
import StateBox from '@/components/StateBox.vue'
import { toYmd } from '@/lib/dates'
import { saveBlob } from '@/lib/download'
import { errKey } from '@/lib/errors'
import { apiBlob } from '@/lib/http'
import { useChildLoad } from '@/lib/load'
import type { ReportCard } from '@/lib/types'
import { periodLabel } from '@/lib/ui'
import { kids } from '@/stores/children'

const { t, locale } = useI18n()
const period = ref('')
const pdfBusy = ref(false)
const pdfError = ref('')
// useChildLoad dan OLDIN: yangi farzand eski chorak kaliti bilan so'ralmasin
watch(
  () => kids.currentId,
  () => {
    period.value = ''
    pdfError.value = ''
  },
)
const { data, loading, error, hidden, reload } = useChildLoad<ReportCard>(
  (id) =>
    `/parent/children/${id}/report-card${period.value ? `?period=${encodeURIComponent(period.value)}` : ''}`,
  { section: 'reportCard', deps: () => period.value },
)

const active = computed(() => period.value || data.value?.period.key || '')
/** "23.12.2026" */
const asOf = computed(() =>
  data.value ? toYmd(data.value.generatedAt).split('-').reverse().join('.') : '',
)
const fmtAverage = (n: number | null) => (n == null ? '—' : n.toFixed(2).replace('.', ','))
const FINAL_CLASS: Record<number, string> = {
  5: 'bg-ok/15 text-ok',
  4: 'bg-brand-soft text-brand',
  3: 'bg-warn/15 text-warn',
  2: 'bg-bad/15 text-bad',
}

const statsTitle = computed(() => {
  const d = data.value
  if (d?.attendance && d.conduct) return t('report.attendanceConduct')
  if (d?.attendance) return t('nav.attendance')
  if (d?.conduct) return t('menu.conduct')
  return t('menu.rating')
})
const stats = computed(() => {
  const d = data.value
  const rows: { k: string; v: string }[] = []
  if (d?.attendance) {
    const a = d.attendance
    rows.push(
      { k: 'excused', v: String(a.absentExcused) },
      { k: 'unexcused', v: String(a.absentUnexcused) },
      { k: 'late', v: String(a.late) },
      { k: 'partial', v: String(a.partialDays) },
    )
  }
  if (d?.conduct) {
    rows.push(
      { k: 'positive', v: d.conduct.positive ? `+${d.conduct.positive}` : '0' },
      { k: 'negative', v: d.conduct.negative ? `−${d.conduct.negative}` : '0' },
    )
  }
  if (d?.rating) rows.push({ k: 'rank', v: `${d.rating.rank}/${d.rating.total}` })
  return rows
})

async function downloadPdf() {
  const id = kids.currentId
  const key = data.value?.period.key
  if (pdfBusy.value || !id || !key) return
  pdfBusy.value = true
  pdfError.value = ''
  try {
    const blob = await apiBlob(
      `/parent/children/${id}/report-card.pdf?period=${encodeURIComponent(key)}&lang=${locale.value}`,
    )
    saveBlob(blob, `tabel-${key}.pdf`)
  } catch (e) {
    const k = errKey(e)
    pdfError.value = k === 'err.rateLimited' || k === 'err.network' ? k : 'report.pdfError'
  } finally {
    pdfBusy.value = false
  }
}
</script>

<template>
  <div class="space-y-4">
    <PageHead :title="t('report.title')" back />

    <StateBox :loading="loading && !data" :error="error" :hidden="hidden" @retry="reload">
      <div v-if="data" class="space-y-3" :aria-busy="loading">
        <div
          class="flex gap-2 overflow-x-auto pb-1"
          role="group"
          :aria-label="t('grades.period')"
          data-testid="report-periods"
        >
          <button
            v-for="p in data.periods"
            :key="p.key"
            type="button"
            class="chip"
            :class="{ 'chip-on': p.key === active }"
            :aria-pressed="p.key === active"
            :data-period="p.key"
            @click="((period = p.key), (pdfError = ''))"
          >
            {{ periodLabel(p.key, t) }}
          </button>
        </div>

        <p
          v-if="data.period.current"
          class="rounded-xl bg-warn/15 px-3 py-2 text-sm text-warn"
          data-testid="report-current"
        >
          {{ t('report.current', { date: asOf }) }}
        </p>

        <section class="card" data-testid="report-student">
          <h2 class="font-bold [overflow-wrap:anywhere]">
            {{ data.student.fullName }} · {{ data.student.className }}
          </h2>
          <p class="text-sm text-fg-soft">
            {{ t('report.year', { year: data.year.name })
            }}<template v-if="data.homeroom">
              · {{ t('report.homeroom', { name: data.homeroom.fullName }) }}</template
            >
          </p>
        </section>

        <p v-if="!data.subjects.length" class="card py-8 text-center text-fg-soft">
          {{ t('grades.empty') }}
        </p>
        <section v-else class="card py-2">
          <table class="w-full text-sm tabular-nums" data-testid="report-subjects">
            <caption class="sr-only">
              {{
                t('grades.subjects')
              }}
            </caption>
            <thead>
              <tr class="text-xs text-fg-soft">
                <th scope="col" class="py-1 text-left font-semibold">{{ t('grades.subject') }}</th>
                <th scope="col" class="py-1 pl-2 text-right font-semibold">
                  {{ t('report.count') }}
                </th>
                <th scope="col" class="py-1 pl-2 text-right font-semibold">
                  {{ t('report.average') }}
                </th>
                <th scope="col" class="py-1 pl-2 text-right font-semibold">
                  {{ t('report.final') }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(s, i) in data.subjects" :key="i" class="border-t border-line">
                <th scope="row" class="py-2 text-left font-normal [overflow-wrap:anywhere]">
                  {{ s.name }}
                </th>
                <td class="py-2 pl-2 text-right">{{ s.count }}</td>
                <td class="py-2 pl-2 text-right">{{ fmtAverage(s.average) }}</td>
                <td class="py-2 pl-2 text-right">
                  <span
                    v-if="s.final != null"
                    class="inline-flex h-7 w-7 items-center justify-center rounded-lg font-bold"
                    :class="FINAL_CLASS[s.final]"
                    data-testid="report-final"
                    >{{ s.final }}</span
                  >
                  <template v-else>—</template>
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        <section v-if="stats.length" class="card" data-testid="report-stats">
          <h2 class="mb-2 font-bold">{{ statsTitle }}</h2>
          <ul class="grid grid-cols-3 gap-2">
            <li
              v-for="r in stats"
              :key="r.k"
              class="rounded-2xl bg-muted px-2.5 py-2"
              :data-stat="r.k"
            >
              <b class="block text-xl tabular-nums [overflow-wrap:anywhere]">{{ r.v }}</b>
              <span class="block text-xs text-fg-soft">{{ t(`report.stat.${r.k}`) }}</span>
            </li>
          </ul>
        </section>

        <button
          type="button"
          class="btn-primary w-full"
          :disabled="pdfBusy || loading"
          data-testid="report-pdf"
          @click="downloadPdf"
        >
          {{ t('report.pdf') }}
        </button>
        <p v-if="pdfError" class="err" role="alert" data-testid="report-pdf-error">
          {{ t(pdfError) }}
        </p>
      </div>
    </StateBox>
  </div>
</template>
