<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  CalendarClock,
  FileText,
  Hourglass,
  UserCheck,
  ListChecks,
  TriangleAlert,
  ArrowRight,
  X,
  ListPlus,
  ShieldOff,
} from 'lucide-vue-next'
import type { BoardCard, LeadStage } from '@/api/leads.api'
import { LEAD_OPEN_STAGES } from '@/api/leads.api'
import DropdownMenu from '@/components/ui/DropdownMenu.vue'
import type { DropdownItem } from '@/components/ui/DropdownMenu.vue'
import { initials } from '@/utils/format'
import { dueInfo, hasNoTask } from '@/utils/leads'

const props = defineProps<{
  card: BoardCard
  canManage: boolean
  canConvert?: boolean
  now: Date
}>()
const emit = defineEmits<{
  open: [id: string]
  move: [card: BoardCard, to: LeadStage]
  reject: [card: BoardCard]
  convert: [card: BoardCard]
  'add-task': [card: BoardCard]
}>()

const { t } = useI18n()

const due = computed(() =>
  dueInfo(props.card.nextActionAt, props.now, {
    yesterday: t('leads.due.yesterday'),
    today: t('leads.due.today'),
    tomorrow: t('leads.due.tomorrow'),
  }),
)
const noTask = computed(() => hasNoTask(props.card))
const purged = computed(() => !!props.card.piiPurgedAt)
/** Qabul qilingan yoki tozalangan lid sudralmaydi va menyusi yo'q */
const locked = computed(() => props.card.stage === 'won' || purged.value)
const gradeText = computed(() => {
  const g = props.card.targetGrade
  if (g === null) return ''
  return g === 0 ? t('leads.gradePrep') : t('leads.grade', { n: g })
})
const showDocs = computed(
  () =>
    props.card.documents.total > 0 &&
    ['visit', 'assessment', 'offer', 'won'].includes(props.card.stage),
)
const tasksDone = computed(() => props.card.tasks.total - props.card.tasks.open)

/** Klaviatura va sensorli ekran uchun sudrashga muqobil: bosqichga o'tkazish va rad etish */
const menuItems = computed<DropdownItem[]>(() => {
  const items: DropdownItem[] = []
  if (props.canManage) {
    items.push(
      ...LEAD_OPEN_STAGES.filter((s) => s !== props.card.stage).map((s) => ({
        key: `move:${s}`,
        label: t('leads.card.moveTo', { stage: t(`leads.stages.${s}`) }),
        icon: ArrowRight,
      })),
    )
  }
  if (props.canConvert) {
    items.push({ key: 'convert', label: t('leads.card.convert'), icon: UserCheck })
  }
  if (props.canManage) {
    items.push({ key: 'task', label: t('leads.card.addTask'), icon: ListPlus, separator: true })
    items.push({ key: 'lost', label: t('leads.card.reject'), icon: X, danger: true })
  }
  return items
})

function onMenu(key: string) {
  if (key.startsWith('move:')) emit('move', props.card, key.slice(5) as LeadStage)
  else if (key === 'convert') emit('convert', props.card)
  else if (key === 'task') emit('add-task', props.card)
  else if (key === 'lost') emit('reject', props.card)
}
</script>

<template>
  <article
    class="lead-card group rounded-lg border border-border bg-surface p-3 shadow-sm transition-shadow hover:shadow-md"
    :class="canManage && !locked ? 'cursor-grab active:cursor-grabbing' : ''"
    :data-id="card.id"
    :data-locked="locked ? 'true' : undefined"
    :aria-label="card.childFullName"
    data-testid="lead-card"
  >
    <div class="flex items-start justify-between gap-2">
      <button
        type="button"
        class="min-w-0 truncate text-left text-sm font-semibold text-fg hover:text-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
        @click="emit('open', card.id)"
      >
        {{ card.childFullName }}
      </button>
      <DropdownMenu
        v-if="(canManage || canConvert) && !locked"
        :items="menuItems"
        :label="t('leads.card.menu', { name: card.childFullName })"
        trigger-test-id="card-menu"
        @select="onMenu"
      />
    </div>
    <p class="mt-0.5 truncate text-[13px] text-fg-muted">
      <template v-if="gradeText">{{ gradeText }} · </template>{{ card.phone }}
      <template v-if="card.direction"> · {{ card.direction }}</template>
    </p>
    <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
      <span class="rounded-full bg-surface-muted px-2 py-0.5 text-fg-muted">
        {{ t(`leads.sources.${card.source}`) }}
      </span>
      <span
        v-if="due.kind !== 'none'"
        class="inline-flex items-center gap-1 font-medium"
        :class="due.overdue ? 'text-danger' : 'text-fg'"
        :title="card.nextActionNote || undefined"
        data-testid="card-due"
      >
        <CalendarClock class="h-3.5 w-3.5" aria-hidden="true" />{{ due.text }}
      </span>
      <span
        v-if="card.owner?.fullName"
        class="ml-auto inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-primary-100 px-1 text-[12.5px] font-semibold text-primary-700"
        :title="card.owner.fullName"
        >{{ initials(card.owner.fullName) }}</span
      >
    </div>
    <div
      v-if="purged || noTask || card.tasks.total > 0 || showDocs || card.waitlisted"
      class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]"
    >
      <span
        v-if="purged"
        class="inline-flex items-center gap-1 text-fg-muted"
        :title="t('leads.purge.cardTitle')"
        data-testid="card-purged"
      >
        <ShieldOff class="h-3.5 w-3.5" aria-hidden="true" />{{ t('leads.purge.chip') }}
      </span>
      <span
        v-if="noTask"
        class="inline-flex items-center gap-1 text-warning"
        data-testid="card-no-task"
      >
        <TriangleAlert class="h-3.5 w-3.5" aria-hidden="true" />{{ t('leads.card.noTask') }}
      </span>
      <span
        v-if="card.tasks.total > 0"
        class="inline-flex items-center gap-1 text-fg-muted"
        :title="t('leads.card.tasksTitle')"
      >
        <ListChecks class="h-3.5 w-3.5" aria-hidden="true" />{{ tasksDone }}/{{ card.tasks.total }}
      </span>
      <span
        v-if="card.waitlisted"
        class="inline-flex items-center gap-1 text-warning"
        :title="t('leads.card.waitlistTitle')"
        data-testid="card-waitlist"
      >
        <Hourglass class="h-3.5 w-3.5" aria-hidden="true" />{{ t('leads.card.waitlist') }}
      </span>
      <span
        v-if="showDocs"
        class="inline-flex items-center gap-1 text-fg-muted"
        :title="t('leads.card.docsTitle')"
      >
        <FileText class="h-3.5 w-3.5" aria-hidden="true" />{{ card.documents.received }}/{{
          card.documents.total
        }}
      </span>
    </div>
  </article>
</template>
