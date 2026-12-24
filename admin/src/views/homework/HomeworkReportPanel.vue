<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { AlertCircle } from 'lucide-vue-next'
import { homeworkApi } from '@/api/homework.api'
import type { HomeworkReport } from '@/api/types'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { errorMessage } from '@/utils/errors'
import { formatDate } from '@/utils/format'
import { todayTashkent } from '@/utils/scoring'

/** O'qituvchilar bo'yicha berilgan vazifalar soni (dars sanasi bo'yicha) */
const { t } = useI18n()
const to = ref(todayTashkent())
const from = ref(`${to.value.slice(0, 7)}-01`)
const data = ref<HomeworkReport | null>(null)
const loading = ref(false)
const error = ref('')
let seq = 0

const rangeBad = computed(() => !from.value || !to.value || from.value > to.value)

async function load() {
  if (rangeBad.value) return
  const mine = ++seq
  loading.value = true
  error.value = ''
  try {
    const r = await homeworkApi.report(from.value, to.value)
    if (mine === seq) data.value = r
  } catch (e) {
    if (mine !== seq) return
    data.value = null
    error.value = errorMessage(e, t)
  } finally {
    if (mine === seq) loading.value = false
  }
}
onMounted(load)

const kpi = computed(() => {
  const items = data.value?.items ?? []
  return [
    { key: 'total', value: data.value?.total ?? 0 },
    { key: 'gave', value: items.filter((i) => i.count > 0).length },
    { key: 'none', value: items.filter((i) => i.count === 0).length },
  ]
})
</script>

<template>
  <section class="space-y-4" data-testid="homework-report">
    <div class="flex flex-wrap items-end gap-3">
      <BaseInput
        v-model="from"
        type="date"
        :label="t('homework.report.from')"
        data-testid="report-from"
        @change="load"
      />
      <BaseInput
        v-model="to"
        type="date"
        :label="t('homework.report.to')"
        :error="rangeBad ? t('homework.report.rangeError') : ''"
        data-testid="report-to"
        @change="load"
      />
    </div>

    <Skeleton v-if="loading" class="h-40 w-full" />
    <div v-else-if="error" class="card">
      <EmptyState :icon="AlertCircle" :title="t('homework.loadFailed')" :description="error">
        <BaseButton variant="secondary" @click="load">{{ t('common.retry') }}</BaseButton>
      </EmptyState>
    </div>
    <template v-else-if="data">
      <div class="grid grid-cols-3 gap-2">
        <div v-for="k in kpi" :key="k.key" class="rounded-lg bg-surface-muted p-3">
          <p class="text-xl font-semibold text-fg" :data-testid="`report-${k.key}`">
            {{ k.value }}
          </p>
          <p class="text-xs text-fg-muted">{{ t(`homework.report.${k.key}`) }}</p>
        </div>
      </div>
      <div v-if="!data.items.length" class="card">
        <EmptyState :title="t('homework.report.empty')" />
      </div>
      <div v-else class="card overflow-x-auto p-0">
        <table class="w-full text-sm">
          <caption class="sr-only">
            {{
              t('homework.tabs.report')
            }}
          </caption>
          <thead>
            <tr class="border-b border-border text-left text-xs text-fg-muted">
              <th scope="col" class="px-3 py-2">{{ t('homework.report.teacher') }}</th>
              <th scope="col" class="px-3 py-2 text-right">{{ t('homework.report.count') }}</th>
              <th scope="col" class="px-3 py-2 text-right">{{ t('homework.report.withFiles') }}</th>
              <th scope="col" class="px-3 py-2 text-right">{{ t('homework.report.last') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="r in data.items"
              :key="r.teacherId"
              class="border-b border-border last:border-0"
              data-testid="report-row"
            >
              <td class="px-3 py-2 text-fg">{{ r.teacherName }}</td>
              <td class="px-3 py-2 text-right tabular-nums" :class="r.count ? '' : 'text-danger'">
                {{ r.count }}
              </td>
              <td class="px-3 py-2 text-right tabular-nums">{{ r.withFiles }}</td>
              <td class="px-3 py-2 text-right tabular-nums">
                {{ r.lastLessonDate ? formatDate(r.lastLessonDate) : '—' }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </section>
</template>
