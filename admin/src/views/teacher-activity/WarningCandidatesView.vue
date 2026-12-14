<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { RefreshCw, Send, X } from 'lucide-vue-next'
import {
  teacherActivityApi,
  type ActivityWarning,
  type EvaluateResult,
  type WarningStatus,
} from '@/api/teacherActivity.api'
import ActivityTabs from '@/components/teacherActivity/ActivityTabs.vue'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { useConfirm } from '@/composables/useConfirm'
import { useNeedsSchool } from '@/composables/useNeedsSchool'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import { useSchoolContextStore } from '@/stores/school-context'
import { formatDayTimeTashkent } from '@/utils/financeFormat'
import { todayTashkent } from '@/utils/scoring'
import {
  activityErrorMessage,
  isStaleError,
  lateText,
  pctText,
  recentWeekKeys,
  weekLabel,
} from '@/utils/teacherActivity'

const MAX_REASON = 200

const { t } = useI18n()
const router = useRouter()
const toast = useToast()
const { confirm } = useConfirm()
const auth = useAuthStore()
const schoolCtx = useSchoolContextStore()
const needsSchool = useNeedsSchool()

const status = ref<WarningStatus | 'all'>('candidate')
const weekKey = ref('')
const list = ref<ActivityWarning[]>([])
const loaded = ref(false)
const loading = ref(false)
const error = ref('')
const busyId = ref<string | null>(null)
let seq = 0

const weeks = computed(() => recentWeekKeys(todayTashkent(), 12))
const weekOptions = computed(() => [
  { value: '', label: t('teacherActivity.warnings.allWeeks') },
  ...weeks.value.map((w) => ({ value: w, label: weekLabel(w) })),
])
const STATUSES: (WarningStatus | 'all')[] = ['candidate', 'sent', 'dismissed', 'all']

async function load() {
  if (needsSchool.value) return
  const cur = ++seq
  loading.value = true
  error.value = ''
  try {
    const res = await teacherActivityApi.warnings({
      status: status.value === 'all' ? undefined : status.value,
      weekKey: weekKey.value || undefined,
    })
    if (cur !== seq) return
    list.value = res.warnings
    loaded.value = true
  } catch (e) {
    if (cur !== seq) return
    error.value = activityErrorMessage(e, t)
    loaded.value = false
  } finally {
    if (cur === seq) loading.value = false
  }
}
onMounted(load)
watch([status, weekKey], load)
watch(
  () => schoolCtx.schoolId,
  () => {
    if (auth.isSuperadmin && !schoolCtx.schoolId) return
    void load()
  },
)

/** Hamma qator 'Kutilmoqda' bo'lsa holat ustuni ortiqcha */
const showStatusCol = computed(() => list.value.some((w) => w.status !== 'candidate'))

/** Ogohlantirishga sabab bo'lgan ko'rsatkich ajratib ko'rsatiladi */
function metricClass(w: ActivityWarning, key: string): string {
  return (w.reasons as string[]).includes(key)
    ? 'bg-danger/15 text-danger'
    : 'bg-surface-muted text-fg-muted'
}

const candidateCount = computed(() => list.value.filter((w) => w.status === 'candidate').length)

const LEVEL_TONE = { 1: 'warning', 2: 'warning', 3: 'danger' } as const
const STATUS_TONE = { candidate: 'warning', sent: 'primary', dismissed: 'neutral' } as const

async function afterAction(e: unknown) {
  toast.error(activityErrorMessage(e, t))
  // 409/404: yozuv boshqa joyda hal qilingan yoki yo'q: ro'yxat yangilanadi
  if (isStaleError(e)) await load()
}

async function send(w: ActivityWarning) {
  const ok = await confirm({
    title: t('teacherActivity.warnings.sendTitle'),
    message: t('teacherActivity.warnings.sendText', {
      name: w.teacherName ?? '',
      week: weekLabel(w.weekKey),
    }),
    confirmText: t('teacherActivity.warnings.send'),
  })
  if (!ok) return
  busyId.value = w.id
  try {
    await teacherActivityApi.sendWarning(w.id)
    toast.success(t('teacherActivity.warnings.sent'))
    await load()
  } catch (e) {
    await afterAction(e)
  } finally {
    busyId.value = null
  }
}

// ---- Rad etish (sabab majburiy) ----
const dismissing = ref<ActivityWarning | null>(null)
const reason = ref('')
const reasonTouched = ref(false)
const dismissBusy = ref(false)
const reasonError = computed(() => {
  const r = reason.value.trim()
  if (!r) return t('teacherActivity.warnings.reasonRequired')
  if (r.length > MAX_REASON) return t('teacherActivity.form.reasonTooLong', { n: MAX_REASON })
  return ''
})
function openDismiss(w: ActivityWarning) {
  dismissing.value = w
  reason.value = ''
  reasonTouched.value = false
}
async function submitDismiss() {
  reasonTouched.value = true
  const w = dismissing.value
  if (!w || reasonError.value) return
  dismissBusy.value = true
  try {
    await teacherActivityApi.dismissWarning(w.id, reason.value.trim())
    toast.success(t('teacherActivity.warnings.dismissed'))
    dismissing.value = null
    await load()
  } catch (e) {
    if (isStaleError(e)) dismissing.value = null
    await afterAction(e)
  } finally {
    dismissBusy.value = false
  }
}

// ---- Haftani qayta baholash (faqat superadmin) ----
const evalOpen = ref(false)
const evalWeek = ref('')
const evalBusy = ref(false)
function openEval() {
  evalWeek.value = weeks.value[0] ?? ''
  evalOpen.value = true
}
function evalMessage(r: EvaluateResult): string {
  if (r.skipped) return t(`teacherActivity.warnings.skipped.${r.skipped}`)
  return t('teacherActivity.warnings.evalDone', {
    created: r.created,
    candidates: r.candidates,
    sent: r.sent,
  })
}
async function submitEval() {
  evalBusy.value = true
  try {
    const r = await teacherActivityApi.evaluate(evalWeek.value || undefined)
    evalOpen.value = false
    if (r.skipped) toast.info(evalMessage(r))
    else toast.success(evalMessage(r))
    await load()
  } catch (e) {
    toast.error(activityErrorMessage(e, t))
  } finally {
    evalBusy.value = false
  }
}
</script>

<template>
  <div>
    <PageHeader
      :title="t('teacherActivity.title')"
      :description="t('teacherActivity.warnings.subtitle')"
    >
      <template #actions>
        <BaseButton
          v-if="auth.isSuperadmin"
          variant="secondary"
          :disabled="needsSchool"
          data-testid="evaluate-open"
          @click="openEval"
        >
          <RefreshCw class="h-4 w-4" aria-hidden="true" />
          {{ t('teacherActivity.warnings.evaluate') }}
        </BaseButton>
      </template>
    </PageHeader>

    <ActivityTabs :candidates="candidateCount" />

    <EmptyState
      v-if="needsSchool"
      :title="t('teacherActivity.needSchool')"
      :description="t('teacherActivity.needSchoolHint')"
    >
      <BaseButton @click="router.push({ name: 'teacher-activity-network' })">
        {{ t('teacherActivity.network.title') }}
      </BaseButton>
    </EmptyState>

    <template v-else>
      <div class="mb-4 flex flex-wrap items-center gap-2">
        <div
          class="inline-flex rounded-lg border border-border bg-surface p-0.5"
          role="group"
          :aria-label="t('teacherActivity.filter.status')"
        >
          <button
            v-for="s in STATUSES"
            :key="s"
            type="button"
            class="rounded-md px-3 py-1.5 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
            :class="
              status === s
                ? 'bg-primary-600 text-white'
                : 'text-fg-muted hover:bg-surface-muted hover:text-fg'
            "
            :aria-pressed="status === s"
            :data-testid="`wstatus-${s}`"
            @click="status = s"
          >
            {{ s === 'all' ? t('common.all') : t(`teacherActivity.wstatus.${s}`) }}
          </button>
        </div>
        <div class="w-52">
          <BaseSelect
            v-model="weekKey"
            :options="weekOptions"
            :searchable="false"
            :aria-label="t('teacherActivity.warnings.week')"
            data-testid="warnings-week"
          />
        </div>
      </div>

      <EmptyState v-if="error" :title="t('teacherActivity.loadFailed')" :description="error">
        <BaseButton data-testid="warnings-retry" @click="load">{{ t('common.retry') }}</BaseButton>
      </EmptyState>
      <div v-else-if="!loaded" class="space-y-3" role="status" data-testid="warnings-skeleton">
        <span class="sr-only">{{ t('common.loading') }}</span>
        <Skeleton v-for="i in 3" :key="i" class="h-16" />
      </div>
      <EmptyState
        v-else-if="list.length === 0"
        :title="t('teacherActivity.warnings.empty')"
        :description="t('teacherActivity.warnings.emptyHint')"
        data-testid="warnings-empty"
      />

      <section
        v-else
        class="overflow-hidden rounded-xl border border-border bg-surface shadow-card"
        :class="loading ? 'opacity-60' : ''"
        :aria-busy="loading"
      >
        <div class="overflow-x-auto">
          <table class="w-full min-w-[760px] text-left text-sm" data-testid="warnings-table">
            <caption class="sr-only">
              {{
                t('teacherActivity.tabs.warnings')
              }}
            </caption>
            <thead>
              <tr class="border-b border-border text-xs text-fg-muted">
                <th scope="col" class="px-4 py-2 font-medium">
                  {{ t('teacherActivity.col.teacher') }}
                </th>
                <th scope="col" class="px-3 py-2 font-medium">
                  {{ t('teacherActivity.warnings.levelCol') }}
                </th>
                <th scope="col" class="px-3 py-2 font-medium">
                  {{ t('teacherActivity.warnings.numbers') }}
                </th>
                <th v-if="showStatusCol" scope="col" class="px-3 py-2 font-medium">
                  {{ t('teacherActivity.col.status') }}
                </th>
                <th scope="col" class="px-3 py-2 text-right font-medium">
                  {{ t('common.actions') }}
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              <tr v-for="w in list" :key="w.id" :data-testid="`warning-row-${w.id}`">
                <td class="px-4 py-3">
                  <p class="font-medium text-fg">{{ w.teacherName ?? '—' }}</p>
                  <p class="whitespace-nowrap text-xs text-fg-muted">{{ weekLabel(w.weekKey) }}</p>
                </td>
                <td class="px-3 py-3">
                  <BaseBadge :tone="LEVEL_TONE[w.level]" class="whitespace-nowrap">{{
                    t('teacherActivity.level', { n: w.level })
                  }}</BaseBadge>
                </td>
                <td class="px-3 py-3" :title="t('teacherActivity.warnings.frozen')">
                  <!-- Raqamlar: sabab bo'lgan ko'rsatkich qizil, qolgani neytral -->
                  <ul class="flex flex-wrap gap-1.5 text-xs tabular-nums">
                    <li
                      class="whitespace-nowrap rounded-md px-2 py-1"
                      :class="metricClass(w, 'graded')"
                      :data-testid="`wm-graded-${w.id}`"
                    >
                      {{ t('teacherActivity.metric.short') }}
                      <b class="font-semibold">{{ w.metrics.graded }}/{{ w.metrics.planned }}</b>
                      · {{ pctText(w.metrics.gradedPct) }}
                    </li>
                    <li
                      v-if="w.metrics.attendedPct !== null"
                      class="whitespace-nowrap rounded-md px-2 py-1"
                      :class="metricClass(w, 'attendance')"
                      :data-testid="`wm-attendance-${w.id}`"
                    >
                      {{ t('teacherActivity.col.attendance') }}
                      <b class="font-semibold">{{ pctText(w.metrics.attendedPct) }}</b>
                    </li>
                    <li
                      v-if="w.metrics.avgLateDays !== null"
                      class="whitespace-nowrap rounded-md px-2 py-1"
                      :class="metricClass(w, 'late')"
                      :data-testid="`wm-late-${w.id}`"
                    >
                      {{ t('teacherActivity.col.late') }}
                      <b class="font-semibold">{{
                        lateText(w.metrics.avgLateDays, t('teacherActivity.unit.day'))
                      }}</b>
                    </li>
                  </ul>
                </td>
                <td v-if="showStatusCol" class="px-3 py-3">
                  <BaseBadge :tone="STATUS_TONE[w.status]">{{
                    t(`teacherActivity.wstatus.${w.status}`)
                  }}</BaseBadge>
                  <p
                    v-if="w.status === 'dismissed' && w.dismissReason"
                    class="mt-1 max-w-[16rem] text-xs text-fg-muted"
                  >
                    {{ w.dismissReason }}
                  </p>
                  <p v-else-if="w.status === 'sent' && w.sentAt" class="mt-1 text-xs text-fg-muted">
                    {{ formatDayTimeTashkent(w.sentAt) }}
                  </p>
                </td>
                <td class="px-3 py-3">
                  <div
                    v-if="w.status === 'candidate'"
                    class="flex flex-nowrap justify-end gap-1.5 whitespace-nowrap"
                  >
                    <BaseButton
                      size="sm"
                      class="shrink-0 whitespace-nowrap"
                      :loading="busyId === w.id"
                      :disabled="busyId !== null"
                      :aria-label="
                        t('teacherActivity.warnings.sendFor', { name: w.teacherName ?? '' })
                      "
                      :data-testid="`send-${w.id}`"
                      @click="send(w)"
                    >
                      <Send class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {{ t('teacherActivity.warnings.send') }}
                    </BaseButton>
                    <BaseButton
                      size="sm"
                      class="shrink-0 whitespace-nowrap"
                      variant="secondary"
                      :disabled="busyId !== null"
                      :aria-label="
                        t('teacherActivity.warnings.dismissFor', { name: w.teacherName ?? '' })
                      "
                      :data-testid="`dismiss-${w.id}`"
                      @click="openDismiss(w)"
                    >
                      <X class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {{ t('teacherActivity.warnings.dismiss') }}
                    </BaseButton>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="border-t border-border px-4 py-2 text-xs text-fg-muted">
          {{ t('teacherActivity.warnings.frozenNote') }}
        </p>
      </section>
    </template>

    <BaseModal
      :open="!!dismissing"
      :title="t('teacherActivity.warnings.dismissTitle')"
      :description="
        dismissing ? `${dismissing.teacherName ?? ''} · ${weekLabel(dismissing.weekKey)}` : ''
      "
      persistent
      @close="dismissing = null"
    >
      <form id="dismiss-form" novalidate @submit.prevent="submitDismiss">
        <label for="dismiss-reason" class="mb-1.5 block text-sm font-medium text-fg">
          {{ t('teacherActivity.warnings.reason.label') }}
        </label>
        <textarea
          id="dismiss-reason"
          v-model="reason"
          rows="3"
          :maxlength="MAX_REASON"
          class="block w-full resize-y rounded-lg border border-border bg-surface px-3 py-2 text-sm text-fg focus:border-primary-600 focus:outline-none focus:ring-1 focus:ring-primary-600"
          :aria-invalid="reasonTouched && !!reasonError"
          data-testid="dismiss-reason"
        />
        <div class="mt-1 flex justify-between gap-2 text-xs">
          <p
            v-if="reasonTouched && reasonError"
            class="text-danger"
            role="alert"
            data-testid="dismiss-error"
          >
            {{ reasonError }}
          </p>
          <span v-else />
          <span class="tabular-nums text-fg-muted">{{ reason.length }}/{{ MAX_REASON }}</span>
        </div>
      </form>
      <template #footer>
        <BaseButton variant="secondary" @click="dismissing = null">{{
          t('common.cancel')
        }}</BaseButton>
        <BaseButton
          type="submit"
          form="dismiss-form"
          variant="danger"
          :loading="dismissBusy"
          data-testid="dismiss-confirm"
        >
          {{ t('teacherActivity.warnings.dismiss') }}
        </BaseButton>
      </template>
    </BaseModal>

    <BaseModal
      :open="evalOpen"
      :title="t('teacherActivity.warnings.evaluate')"
      :description="t('teacherActivity.warnings.evaluateHint')"
      @close="evalOpen = false"
    >
      <BaseSelect
        v-model="evalWeek"
        :options="weeks.map((w) => ({ value: w, label: weekLabel(w) }))"
        :searchable="false"
        :label="t('teacherActivity.warnings.week')"
        data-testid="evaluate-week"
      />
      <template #footer>
        <BaseButton variant="secondary" @click="evalOpen = false">{{
          t('common.cancel')
        }}</BaseButton>
        <BaseButton :loading="evalBusy" data-testid="evaluate-confirm" @click="submitEval">
          {{ t('teacherActivity.warnings.evaluate') }}
        </BaseButton>
      </template>
    </BaseModal>
  </div>
</template>
