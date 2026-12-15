<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import {
  ArrowLeft,
  ArrowRight,
  ClipboardCheck,
  Copy,
  Hourglass,
  Info,
  MessageSquare,
  ShieldOff,
  Trash2,
  Send,
  Pencil,
  Phone,
  Plus,
  UserRound,
  Users,
  X,
} from 'lucide-vue-next'
import type { Component } from 'vue'
import type {
  InterviewPayload,
  LeadDetail,
  LeadActivity,
  LeadCallOutcome,
  LeadDocStatus,
  LeadStage,
  LeadTask,
} from '@/api/leads.api'
import { LEAD_CALL_OUTCOMES } from '@/api/leads.api'
import { isApiError } from '@/api/errors'
import LeadPurgeModal from '@/components/leads/LeadPurgeModal.vue'
import LeadMessageModal from '@/components/leads/LeadMessageModal.vue'
import LeadEventRegisterModal from '@/components/events/LeadEventRegisterModal.vue'
import LeadEventsCard from '@/components/events/LeadEventsCard.vue'
import ExamLinkModal from '@/components/leads/ExamLinkModal.vue'
import InterviewModal from '@/components/leads/InterviewModal.vue'
import LeadConvertModal from '@/components/leads/LeadConvertModal.vue'
import LeadDocumentsCard from '@/components/leads/LeadDocumentsCard.vue'
import LeadExamCard from '@/components/leads/LeadExamCard.vue'
import LeadInterviewCard from '@/components/leads/LeadInterviewCard.vue'
import WaitlistModal from '@/components/leads/WaitlistModal.vue'
import LeadEditModal from '@/components/leads/LeadEditModal.vue'
import LeadStageBar from '@/components/leads/LeadStageBar.vue'
import LostReasonModal from '@/components/leads/LostReasonModal.vue'
import TaskCompleteModal from '@/components/leads/TaskCompleteModal.vue'
import TaskFormModal from '@/components/leads/TaskFormModal.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { useLeadProfile } from '@/composables/useLeadProfile'
import type { StageResult } from '@/composables/useLeadProfile'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import { useLeadsSettingsStore } from '@/stores/leadsSettings'
import { formatDate } from '@/utils/format'
import {
  dueInfo,
  isOpenStage,
  leadErrorMessage,
  shortDateTime,
  STAGE_TONE,
  telHref,
} from '@/utils/leads'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const auth = useAuthStore()
const settings = useLeadsSettingsStore()

const id = computed(() => String(route.params.id))
const p = useLeadProfile(id)
const canManage = computed(() => auth.hasPermission('leads.manage'))
const canConvert = computed(() => auth.hasPermission('leads.convert'))
/** Tozalangan (piiPurgedAt) lidda barcha o'zgartirish amallari yopiq */
const purged = computed(() => !!p.lead.value?.piiPurgedAt)
const canEdit = computed(() => canManage.value && !purged.value)
const canConv = computed(() => canConvert.value && !purged.value)
const purgeOpen = ref(false)
async function onPurged(next: LeadDetail) {
  purgeOpen.value = false
  toast.success(t('leads.purge.done'))
  p.lead.value = next
  await p.refresh()
}
const canFinanceView = computed(() => auth.hasPermission('finance.view'))

const editOpen = ref(false)
const messageOpen = ref(false)
const taskOpen = ref(false)
const lostOpen = ref(false)
const lostSaving = ref(false)
const completing = ref<LeadTask | null>(null)
const convertOpen = ref(false)
const examOpen = ref(false)
const eventRegOpen = ref(false)
/** Bekor qilinmagan yozilishlar: ro'yxatda qayta yozish taklif qilinmaydi */
const activeEventIds = computed(
  () =>
    new Set(
      (p.lead.value?.events ?? []).filter((e) => e.status !== 'cancelled').map((e) => e.eventId),
    ),
)
const interviewOpen = ref(false)
const waitlistOpen = ref(false)
const docBusy = ref<string | null>(null)
const admissionSaving = ref(false)

const now = new Date()
const words = {
  yesterday: t('leads.due.yesterday'),
  today: t('leads.due.today'),
  tomorrow: t('leads.due.tomorrow'),
}

onMounted(() => {
  void settings.load()
  void p.load()
})
watch(id, () => void p.load())

// ---------- Bosqich ----------
function reportStage(r: StageResult) {
  if (r === 'saved') toast.success(t('leads.profile.stageSaved'))
  else if (r === 'won-blocked') toast.info(t('leads.board.wonBlocked'))
  else if (r === 'conflict') toast.error(t('leads.board.conflict'))
  else if (r === 'error') toast.error(t('leads.board.saveFailed'))
}
async function onStage(stage: LeadStage) {
  // "Qabul qilindi" faqat usta orqali (leads.convert)
  if (stage === 'won') {
    if (canConv.value && p.lead.value && isOpenStage(p.lead.value.stage)) {
      convertOpen.value = true
    } else {
      reportStage('won-blocked')
    }
    return
  }
  reportStage(await p.setStage(stage))
}
async function confirmLost(payload: { lostReason: string; lostNote?: string; remindAt?: string }) {
  lostSaving.value = true
  try {
    reportStage(await p.setStage('lost', payload))
    lostOpen.value = false
  } finally {
    lostSaving.value = false
  }
}

// ---------- L2: qabul qilish, hujjatlar, imtihon, suhbat, kutish ro'yxati ----------
function admissionError(e: unknown): string {
  // 403 da server aniq sabab beradi (masalan "Imtihon moduli yoqilmagan")
  if (isApiError(e) && e.status === 403 && e.message && !/^Request failed/.test(e.message)) {
    return e.message
  }
  return leadErrorMessage(e, t)
}
async function guarded(fn: () => Promise<void>): Promise<boolean> {
  admissionSaving.value = true
  try {
    await fn()
    return true
  } catch (e) {
    toast.error(admissionError(e))
    return false
  } finally {
    admissionSaving.value = false
  }
}
async function onDoc(key: string, status: LeadDocStatus) {
  docBusy.value = key
  try {
    await p.setDocument(key, status)
  } catch (e) {
    toast.error(admissionError(e))
    await p.refreshLeadOnly()
  } finally {
    docBusy.value = null
  }
}
async function onExam(candidateId: string | undefined) {
  const ok = await guarded(async () => {
    const created = await p.linkExam(candidateId)
    toast.success(t(created ? 'leads.exam.created' : 'leads.exam.linked'))
  })
  if (ok) examOpen.value = false
}
async function onInterview(payload: InterviewPayload) {
  const ok = await guarded(async () => {
    await p.saveInterview(payload)
    toast.success(t('leads.interview.saved'))
  })
  if (ok) interviewOpen.value = false
}
async function onWaitlistSave(payload: { grade: number; academicYearId: string }) {
  const ok = await guarded(async () => {
    await p.saveWaitlist(payload)
    toast.success(t('leads.waitlist.saved'))
  })
  if (ok) waitlistOpen.value = false
}
async function onWaitlistRemove() {
  const ok = await guarded(async () => {
    await p.removeWaitlist()
    toast.success(t('leads.waitlist.removed'))
  })
  if (ok) waitlistOpen.value = false
}
const waitlistText = computed(() => {
  const w = p.lead.value?.waitlist
  if (!w) return ''
  const grade = w.grade === 0 ? t('leads.gradePrep') : t('leads.grade', { n: w.grade })
  return w.position !== null
    ? t('leads.waitlist.badgePos', { grade, n: w.position })
    : t('leads.waitlist.badge', { grade })
})
const closedLead = computed(() => !!p.lead.value && !isOpenStage(p.lead.value.stage))

// ---------- Faoliyat ----------
const noteText = ref('')
const logging = ref(false)
async function log(type: 'note' | 'call', outcome?: LeadCallOutcome) {
  const text = noteText.value.trim()
  if (type === 'note' && !text) return
  logging.value = true
  try {
    await p.logActivity({ type, text, outcome })
    noteText.value = ''
  } catch (e) {
    toast.error(leadErrorMessage(e, t))
  } finally {
    logging.value = false
  }
}

const ACTIVITY_ICON: Record<LeadActivity['type'], Component> = {
  call: Phone,
  note: MessageSquare,
  meeting: Users,
  stage: ArrowRight,
  owner: UserRound,
  assessment: ClipboardCheck,
  system: Info,
}
function activityTitle(a: LeadActivity): string {
  if (a.type === 'stage' && a.toStage) {
    const base = a.fromStage
      ? t('leads.activity.stage', {
          from: t(`leads.stages.${a.fromStage}`),
          to: t(`leads.stages.${a.toStage}`),
        })
      : t('leads.activity.stageTo', { to: t(`leads.stages.${a.toStage}`) })
    return a.text ? `${base} — ${a.text}` : base
  }
  if (a.type === 'call') {
    const o = a.outcome ? t(`leads.outcomes.${a.outcome}`) : t('leads.activity.call')
    return a.text ? `${o} — ${a.text}` : o
  }
  return a.text
}

// ---------- Vazifalar ----------
const openTasks = computed(() => p.tasks.value.filter((x) => x.status === 'open'))
const doneTasks = computed(() =>
  p.tasks.value
    .filter((x) => x.status === 'done')
    .slice(-3)
    .reverse(),
)
async function cancelTask(task: LeadTask) {
  try {
    await p.cancelTask(task.id)
  } catch (e) {
    toast.error(leadErrorMessage(e, t))
  }
}
async function onEventRegistered() {
  eventRegOpen.value = false
  await p.refresh()
}
async function onTaskDone() {
  completing.value = null
  await p.refresh()
}
async function onTaskSaved() {
  taskOpen.value = false
  await p.refresh()
}

const nextAction = computed(() => {
  const first = openTasks.value[0]
  return first
    ? {
        task: first,
        due: dueInfo(first.dueAt, now, words),
        label: first.note || t(`leads.taskTypes.${first.type}`),
      }
    : null
})

// ---------- Mas'ul ----------
const notMine = computed(() => !!auth.user && p.lead.value?.ownerId !== auth.user.id)
async function assignToMe() {
  if (!auth.user) return
  try {
    await p.assignTo(auth.user.id)
    toast.success(t('leads.profile.assigned'))
  } catch (e) {
    toast.error(leadErrorMessage(e, t))
  }
}

async function copyPhone() {
  try {
    await navigator.clipboard.writeText(p.lead.value?.phone ?? '')
    toast.success(t('leads.profile.copied'))
  } catch {
    toast.error(t('leads.profile.copyFailed'))
  }
}

const gradeText = computed(() => {
  const g = p.lead.value?.targetGrade
  if (g === null || g === undefined) return ''
  return g === 0 ? t('leads.gradePrep') : t('leads.grade', { n: g })
})
const relationText = computed(() =>
  p.lead.value ? t(`leads.relation.${p.lead.value.relation}`) : '',
)

const infoRows = computed(() => {
  const l = p.lead.value
  if (!l) return []
  return [
    { k: 'child', v: l.childFullName + (l.birthDate ? `, ${formatDate(l.birthDate)}` : '') },
    { k: 'target', v: gradeText.value || '—' },
    {
      k: 'parent',
      v: l.contactName ? `${l.contactName} (${relationText.value})` : relationText.value,
    },
    { k: 'currentSchool', v: l.currentSchool || '—' },
    {
      k: 'source',
      v: t(`leads.sources.${l.source}`) + (l.sourceDetail ? ` · ${l.sourceDetail}` : ''),
    },
    { k: 'created', v: shortDateTime(l.createdAt) },
  ]
})
</script>

<template>
  <div>
    <button
      type="button"
      class="mb-3 inline-flex items-center gap-1.5 text-sm text-fg-muted hover:text-fg"
      data-testid="back"
      @click="router.push({ name: 'leads' })"
    >
      <ArrowLeft class="h-4 w-4" aria-hidden="true" />{{ t('leads.profile.back') }}
    </button>

    <div v-if="p.loading.value && !p.lead.value" class="space-y-3">
      <Skeleton class="h-10 w-72" />
      <Skeleton class="h-10 w-full" />
      <Skeleton class="h-64 w-full" />
    </div>
    <EmptyState v-else-if="p.error.value === 'notFound'" :title="t('leads.profile.notFound')" />
    <div
      v-else-if="p.error.value === 'failed'"
      class="rounded-xl border border-border bg-surface p-6 text-center"
      role="alert"
    >
      <p class="text-sm text-fg">{{ t('leads.loadError') }}</p>
      <BaseButton class="mt-3" variant="secondary" @click="p.load()">{{
        t('common.retry')
      }}</BaseButton>
    </div>

    <template v-else-if="p.lead.value">
      <!-- Sarlavha -->
      <header class="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0">
          <h1 class="truncate text-xl font-semibold text-fg sm:text-2xl" data-testid="lead-name">
            {{ p.lead.value.childFullName }}
          </h1>
          <div class="mt-1.5 flex flex-wrap items-center gap-2 text-[13px]">
            <span
              class="rounded-full px-2.5 py-0.5 font-medium"
              :class="{
                'bg-surface-muted text-fg-muted': STAGE_TONE[p.lead.value.stage] === 'neutral',
                'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300':
                  STAGE_TONE[p.lead.value.stage] === 'info',
                'bg-primary-100 text-primary-700': STAGE_TONE[p.lead.value.stage] === 'primary',
                'bg-warning-soft text-warning': STAGE_TONE[p.lead.value.stage] === 'warning',
                'bg-success-soft text-success': STAGE_TONE[p.lead.value.stage] === 'success',
                'bg-danger-soft text-danger': STAGE_TONE[p.lead.value.stage] === 'danger',
              }"
              data-testid="stage-chip"
              >{{ t(`leads.stages.${p.lead.value.stage}`) }}</span
            >
            <span v-if="gradeText" class="text-fg-muted">{{ gradeText }}</span>
            <span
              v-if="p.lead.value.existingFamily"
              class="rounded-full bg-primary-50 px-2.5 py-0.5 font-medium text-primary-700"
              data-testid="chip-family"
              >{{ t('leads.profile.existingFamily') }}</span
            >
            <span
              v-if="p.lead.value.duplicateOf"
              class="rounded-full bg-warning-soft px-2.5 py-0.5 font-medium text-warning"
              >{{ t('leads.profile.duplicate') }}</span
            >
            <span
              v-if="purged"
              class="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2.5 py-0.5 font-medium text-fg-muted"
              data-testid="chip-purged"
            >
              <ShieldOff class="h-3.5 w-3.5" aria-hidden="true" />{{ t('leads.purge.chip') }}
            </span>
            <span
              v-if="p.lead.value.waitlist"
              class="inline-flex items-center gap-1 rounded-full bg-warning-soft px-2.5 py-0.5 font-medium text-warning"
              data-testid="chip-waitlist"
            >
              <Hourglass class="h-3.5 w-3.5" aria-hidden="true" />{{ waitlistText }}
            </span>
          </div>
        </div>
        <div class="flex flex-wrap gap-2">
          <BaseButton
            v-if="canEdit"
            variant="secondary"
            data-testid="edit"
            @click="editOpen = true"
          >
            <Pencil class="h-4 w-4" aria-hidden="true" />{{ t('leads.profile.edit') }}
          </BaseButton>
          <BaseButton
            v-if="canEdit"
            variant="secondary"
            data-testid="message-open"
            @click="messageOpen = true"
          >
            <Send class="h-4 w-4" aria-hidden="true" />{{ t('leads.message.open') }}
          </BaseButton>
          <BaseButton
            v-if="canEdit && isOpenStage(p.lead.value.stage)"
            variant="secondary"
            data-testid="waitlist-open"
            @click="waitlistOpen = true"
          >
            <Hourglass class="h-4 w-4" aria-hidden="true" />{{
              p.lead.value.waitlist ? t('leads.waitlist.change') : t('leads.waitlist.title')
            }}
          </BaseButton>
          <BaseButton
            v-if="canConv && isOpenStage(p.lead.value.stage)"
            data-testid="convert"
            @click="convertOpen = true"
          >
            {{ t('leads.profile.convert') }}
          </BaseButton>
        </div>
      </header>

      <!-- Bosqichlar chizig'i (sudrashga muqobil) -->
      <div class="mb-4">
        <LeadStageBar
          :stage="p.lead.value.stage"
          :can-manage="canEdit"
          :can-convert="canConv"
          @select="onStage"
        />
        <div v-if="canEdit && isOpenStage(p.lead.value.stage)" class="mt-2 text-right">
          <button
            type="button"
            class="text-[13px] font-medium text-danger hover:underline"
            data-testid="reject"
            @click="lostOpen = true"
          >
            {{ t('leads.card.reject') }}
          </button>
        </div>
      </div>

      <div
        v-if="purged"
        class="mb-4 flex items-start gap-2 rounded-xl border border-border bg-surface-muted px-4 py-3 text-sm text-fg"
        role="status"
        data-testid="purged-banner"
      >
        <ShieldOff class="mt-0.5 h-4 w-4 shrink-0 text-fg-muted" aria-hidden="true" />
        <div>
          <b>{{
            t('leads.purge.banner', {
              date: p.lead.value.piiPurgedAt ? formatDate(p.lead.value.piiPurgedAt) : '',
            })
          }}</b>
          <span class="block text-[13px] text-fg-muted">{{ t('leads.purge.bannerHint') }}</span>
        </div>
      </div>

      <div
        v-if="p.lead.value.stage === 'lost'"
        class="mb-4 rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-fg"
        data-testid="lost-banner"
      >
        <b>{{ t('leads.profile.lostBanner', { reason: p.lead.value.lostReason ?? '—' }) }}</b>
        <span v-if="p.lead.value.lostNote"> — {{ p.lead.value.lostNote }}</span>
        <span v-if="!purged" class="block text-[13px] text-fg-muted">{{
          t('leads.profile.reopenHint')
        }}</span>
      </div>

      <div class="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <!-- 1-ustun: ma'lumot -->
        <div class="space-y-4">
          <section class="rounded-xl border border-border bg-surface p-4" data-testid="info-card">
            <h2 class="mb-3 text-sm font-semibold text-fg">{{ t('leads.profile.info') }}</h2>
            <dl class="space-y-2 text-sm">
              <div v-for="r in infoRows" :key="r.k" class="flex gap-3">
                <dt class="w-28 shrink-0 text-[13px] text-fg-muted">
                  {{ t(`leads.profile.rows.${r.k}`) }}
                </dt>
                <dd class="min-w-0 text-fg">{{ r.v }}</dd>
              </div>
              <div v-if="!purged" class="flex gap-3">
                <dt class="w-28 shrink-0 text-[13px] text-fg-muted">
                  {{ t('leads.profile.rows.phone') }}
                </dt>
                <dd class="min-w-0 text-fg">
                  <a
                    :href="telHref(p.lead.value.phone)"
                    class="text-primary-700 hover:underline"
                    data-testid="lead-phone-full"
                    >{{ p.lead.value.phone }}</a
                  >
                  <button
                    type="button"
                    class="ml-2 inline-flex items-center gap-1 text-[13px] text-fg-muted hover:text-fg"
                    :aria-label="t('leads.profile.copy')"
                    @click="copyPhone"
                  >
                    <Copy class="h-3.5 w-3.5" aria-hidden="true" />{{ t('leads.profile.copy') }}
                  </button>
                  <span v-if="p.lead.value.phone2" class="block text-fg-muted">{{
                    p.lead.value.phone2
                  }}</span>
                </dd>
              </div>
              <div class="flex gap-3">
                <dt class="w-28 shrink-0 text-[13px] text-fg-muted">
                  {{ t('leads.profile.rows.owner') }}
                </dt>
                <dd class="min-w-0 text-fg">
                  {{ p.lead.value.owner?.fullName ?? t('leads.form.ownerNone') }}
                  <button
                    v-if="canEdit && notMine"
                    type="button"
                    class="ml-2 text-[13px] font-medium text-primary-700 hover:underline"
                    data-testid="assign-me"
                    @click="assignToMe"
                  >
                    {{ t('leads.profile.assignMe') }}
                  </button>
                </dd>
              </div>
              <div v-if="p.lead.value.studentId" class="flex gap-3" data-testid="row-student">
                <dt class="w-28 shrink-0 text-[13px] text-fg-muted">
                  {{ t('leads.profile.rows.student') }}
                </dt>
                <dd class="min-w-0 text-fg">
                  <RouterLink
                    :to="{ name: 'student-profile', params: { id: p.lead.value.studentId } }"
                    class="font-medium text-primary-700 hover:underline"
                    data-testid="link-student"
                    >{{ t('leads.profile.openStudent') }}</RouterLink
                  >
                </dd>
              </div>
              <div v-if="p.lead.value.contractId && canFinanceView" class="flex gap-3">
                <dt class="w-28 shrink-0 text-[13px] text-fg-muted">
                  {{ t('leads.profile.rows.contract') }}
                </dt>
                <dd class="min-w-0 text-fg">
                  <RouterLink
                    :to="{ name: 'finance-contract', params: { id: p.lead.value.contractId } }"
                    class="font-medium text-primary-700 hover:underline"
                    data-testid="link-contract"
                    >{{ t('leads.profile.openContract') }}</RouterLink
                  >
                </dd>
              </div>
            </dl>
          </section>
          <LeadDocumentsCard
            :defs="settings.documents"
            :docs="p.lead.value.documents ?? []"
            :can-manage="canEdit"
            :busy-key="docBusy"
            @set="onDoc"
          />
          <section
            v-if="canManage && !purged"
            class="rounded-xl border border-danger/30 bg-surface p-4"
            data-testid="danger-zone"
          >
            <h2 class="mb-1 text-sm font-semibold text-danger">{{ t('leads.purge.zone') }}</h2>
            <p class="mb-3 text-[13px] text-fg-muted">{{ t('leads.purge.zoneHint') }}</p>
            <BaseButton
              variant="danger"
              size="sm"
              data-testid="purge-open"
              @click="purgeOpen = true"
            >
              <Trash2 class="h-4 w-4" aria-hidden="true" />{{ t('leads.purge.open') }}
            </BaseButton>
          </section>
        </div>

        <!-- 2-ustun: keyingi harakat, vazifalar -->
        <div class="space-y-4">
          <section class="rounded-xl border border-border bg-surface p-4" data-testid="next-action">
            <h2 class="mb-2 text-sm font-semibold text-fg">{{ t('leads.profile.nextAction') }}</h2>
            <template v-if="nextAction">
              <p
                class="text-sm font-semibold"
                :class="nextAction.due.overdue ? 'text-danger' : 'text-fg'"
              >
                {{ nextAction.due.text }}
              </p>
              <p class="text-sm text-fg">{{ nextAction.label }}</p>
            </template>
            <p
              v-else-if="isOpenStage(p.lead.value.stage)"
              class="text-sm text-warning"
              data-testid="no-task-warning"
            >
              {{ t('leads.card.noTask') }}
            </p>
            <p v-else class="text-sm text-fg-muted">—</p>
          </section>

          <section class="rounded-xl border border-border bg-surface p-4" data-testid="tasks-card">
            <div class="mb-3 flex items-center justify-between">
              <h2 class="text-sm font-semibold text-fg">{{ t('leads.profile.tasks') }}</h2>
              <BaseButton
                v-if="canEdit"
                size="sm"
                variant="secondary"
                data-testid="add-task"
                @click="taskOpen = true"
              >
                <Plus class="h-4 w-4" aria-hidden="true" />{{ t('leads.task.add') }}
              </BaseButton>
            </div>
            <ul v-if="openTasks.length || doneTasks.length" class="space-y-2">
              <li
                v-for="x in openTasks"
                :key="x.id"
                class="flex items-start gap-2 rounded-lg border border-border px-3 py-2"
                data-testid="task-open"
              >
                <div class="min-w-0 flex-1">
                  <p class="text-sm font-medium text-fg">
                    {{ t(`leads.taskTypes.${x.type}`) }}
                    <span
                      class="font-normal"
                      :class="x.isOverdue ? 'text-danger' : 'text-fg-muted'"
                    >
                      · {{ dueInfo(x.dueAt, now, words).text }}
                    </span>
                  </p>
                  <p v-if="x.note" class="truncate text-[13px] text-fg-muted">{{ x.note }}</p>
                  <p v-if="x.assignee?.fullName" class="text-[13px] text-fg-muted">
                    {{ x.assignee.fullName }}
                  </p>
                </div>
                <template v-if="canEdit">
                  <BaseButton size="sm" data-testid="task-complete" @click="completing = x">
                    {{ t('leads.tasks.done') }}
                  </BaseButton>
                  <button
                    type="button"
                    class="rounded-lg p-1.5 text-fg-muted hover:bg-surface-muted hover:text-danger"
                    :aria-label="t('leads.task.cancel')"
                    @click="cancelTask(x)"
                  >
                    <X class="h-4 w-4" aria-hidden="true" />
                  </button>
                </template>
              </li>
              <li
                v-for="x in doneTasks"
                :key="x.id"
                class="rounded-lg bg-surface-muted/60 px-3 py-2 text-[13px] text-fg-muted"
              >
                <span class="line-through">{{ t(`leads.taskTypes.${x.type}`) }}</span>
                · {{ t('leads.task.doneAt', { when: x.doneAt ? shortDateTime(x.doneAt) : '' }) }}
                <span v-if="x.result" class="block text-fg">{{ x.result }}</span>
              </li>
            </ul>
            <p v-else class="text-[13px] text-fg-muted">{{ t('leads.task.none') }}</p>
          </section>

          <LeadExamCard
            :candidate-id="p.lead.value.examCandidateId"
            :assessment="p.lead.value.assessment ?? null"
            :can-manage="canEdit"
            :closed="closedLead"
            @enroll="examOpen = true"
          />
          <LeadInterviewCard
            :interview="p.lead.value.interview ?? null"
            :criteria="settings.interviewCriteria"
            :can-manage="canEdit"
            :closed="closedLead"
            @edit="interviewOpen = true"
          />
          <LeadEventsCard
            :events="p.lead.value.events ?? []"
            :can-manage="canEdit"
            :closed="closedLead"
            @register="eventRegOpen = true"
          />
        </div>

        <!-- 3-ustun: faoliyat tarixi -->
        <section
          class="flex flex-col rounded-xl border border-border bg-surface p-4 lg:col-span-2 xl:col-span-1"
          data-testid="activity"
        >
          <h2 class="mb-3 text-sm font-semibold text-fg">{{ t('leads.profile.activity') }}</h2>
          <div v-if="canEdit" class="mb-4">
            <textarea
              v-model="noteText"
              rows="2"
              maxlength="2000"
              :placeholder="t('leads.activity.placeholder')"
              :aria-label="t('leads.activity.placeholder')"
              class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-fg placeholder:text-fg-muted/70 focus:border-primary-500"
              data-testid="activity-text"
            />
            <div class="mt-2 flex flex-wrap items-center gap-2">
              <BaseButton
                v-for="o in LEAD_CALL_OUTCOMES"
                :key="o"
                size="sm"
                variant="secondary"
                :disabled="logging"
                :data-testid="`call-${o}`"
                @click="log('call', o)"
              >
                <Phone class="h-3.5 w-3.5" aria-hidden="true" />{{ t(`leads.outcomes.${o}`) }}
              </BaseButton>
              <BaseButton
                size="sm"
                class="ml-auto"
                :loading="logging"
                :disabled="!noteText.trim()"
                data-testid="save-note"
                @click="log('note')"
              >
                {{ t('leads.activity.saveNote') }}
              </BaseButton>
            </div>
          </div>
          <ul v-if="p.activities.value.length" class="space-y-3">
            <li
              v-for="a in p.activities.value"
              :key="a.id"
              class="flex gap-2.5"
              data-testid="activity-item"
            >
              <span
                class="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-muted text-fg-muted"
              >
                <component :is="ACTIVITY_ICON[a.type]" class="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <div class="min-w-0">
                <p class="break-words text-sm text-fg">{{ activityTitle(a) }}</p>
                <p class="text-[13px] text-fg-muted">
                  {{ a.by?.fullName ?? t('leads.activity.system') }} · {{ shortDateTime(a.at) }}
                </p>
              </div>
            </li>
          </ul>
          <p v-else class="text-[13px] text-fg-muted">{{ t('leads.activity.empty') }}</p>
          <BaseButton
            v-if="p.activities.value.length < p.activityTotal.value"
            class="mt-3 self-start"
            size="sm"
            variant="ghost"
            @click="p.moreActivities()"
          >
            {{ t('leads.activity.more') }}
          </BaseButton>
        </section>
      </div>

      <LeadEditModal
        v-if="canEdit"
        :open="editOpen"
        :lead="p.lead.value"
        @close="editOpen = false"
        @saved="
          () => {
            editOpen = false
            void p.refresh()
          }
        "
      />
      <LeadMessageModal
        v-if="canEdit"
        :open="messageOpen"
        :lead-id="p.lead.value.id"
        :lead-name="p.lead.value.childFullName"
        :templates="settings.messageTemplates"
        @close="messageOpen = false"
        @sent="p.refresh()"
      />
      <TaskFormModal
        :open="taskOpen"
        :lead-id="p.lead.value.id"
        :subtitle="p.lead.value.childFullName"
        @close="taskOpen = false"
        @saved="onTaskSaved"
      />
      <TaskCompleteModal
        :task="completing"
        :subtitle="
          completing
            ? `${p.lead.value.childFullName} · ${t(`leads.taskTypes.${completing.type}`)}`
            : undefined
        "
        @close="completing = null"
        @done="onTaskDone"
        @already="onTaskDone"
      />
      <LeadConvertModal
        v-if="canConv"
        :open="convertOpen"
        :lead="p.lead.value"
        @close="convertOpen = false"
        @changed="p.refresh()"
        @finished="p.refresh()"
      />
      <ExamLinkModal
        :open="examOpen"
        :lead-name="p.lead.value.childFullName"
        :loading="admissionSaving"
        @close="examOpen = false"
        @confirm="onExam"
      />
      <LeadEventRegisterModal
        :open="eventRegOpen"
        :lead-id="p.lead.value.id"
        :registered-event-ids="activeEventIds"
        @close="eventRegOpen = false"
        @done="onEventRegistered"
      />
      <InterviewModal
        :open="interviewOpen"
        :lead-name="p.lead.value.childFullName"
        :criteria="settings.interviewCriteria"
        :interview="p.lead.value.interview ?? null"
        :loading="admissionSaving"
        @close="interviewOpen = false"
        @save="onInterview"
      />
      <WaitlistModal
        :open="waitlistOpen"
        :lead-name="p.lead.value.childFullName"
        :waitlist="p.lead.value.waitlist ?? null"
        :default-grade="p.lead.value.targetGrade"
        :default-year-id="p.lead.value.targetAcademicYearId"
        :loading="admissionSaving"
        @close="waitlistOpen = false"
        @save="onWaitlistSave"
        @remove="onWaitlistRemove"
      />
      <LeadPurgeModal
        v-if="canManage"
        :open="purgeOpen"
        :lead="p.lead.value"
        @close="purgeOpen = false"
        @done="onPurged"
      />
      <LostReasonModal
        :open="lostOpen"
        :lead-name="p.lead.value.childFullName"
        :reasons="settings.lostReasons"
        :loading="lostSaving"
        @close="lostOpen = false"
        @confirm="confirmLost"
      />
    </template>
  </div>
</template>
