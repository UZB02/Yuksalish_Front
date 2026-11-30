<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  Archive,
  ArchiveRestore,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  Pencil,
  Share2,
  Trash2,
  X,
} from 'lucide-vue-next'
import type { Question, QuestionListItem, QuestionStatus } from '@/api/types'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { formatDate } from '@/utils/format'
import BlocksView from './BlocksView.vue'

/**
 * Savolni tanlanganda ko'rsatadigan panel (katta ekranda o'ngda, telefonda pastdan chiqadigan oyna).
 * Sarlavha (holat/tur/qiyinlik) ro'yxat qatoridan darrov chiqadi; to'liq matn, rasm va javob kaliti
 * `detail` kelgach to'ldiriladi.
 */
const props = defineProps<{
  item: QuestionListItem
  detail: Question | null
  loading: boolean
  failed: boolean
  /** Savol raqami (ro'yxatdagi tartib) */
  num: number
  /** Joriy sahifadagi o'rni (1 dan) va sahifadagi savollar soni */
  position: number
  count: number
  variant: 'panel' | 'sheet'
}>()
const emit = defineEmits<{
  step: [delta: -1 | 1]
  action: [key: string]
  close: []
  retry: []
}>()
const { t } = useI18n()

const STATUS_TONE: Record<QuestionStatus, 'neutral' | 'success' | 'warning'> = {
  draft: 'warning',
  active: 'success',
  archived: 'neutral',
}
const DIFFICULTY_TONE = { 1: 'success', 2: 'info', 3: 'danger' } as const

const correctIds = computed(() => {
  const a = props.detail?.answer
  return new Set([...(a?.optionIds ?? []), ...(a?.optionId ? [a.optionId] : [])])
})
const isChoice = computed(() => props.item.type === 'single' || props.item.type === 'multi')
const accepted = computed(() => props.detail?.answer?.acceptedAnswers ?? [])
const sharingText = computed(() =>
  props.item.sharedWithMe
    ? t('exams.questions.panel.sharedWithMe')
    : props.item.isShared
      ? t('exams.questions.panel.shared')
      : t('exams.questions.panel.private'),
)
const letter = (i: number) => String.fromCharCode(65 + i)

const closeBtn = ref<HTMLButtonElement | null>(null)
onMounted(async () => {
  if (props.variant !== 'sheet') return
  await nextTick()
  closeBtn.value?.focus({ preventScroll: true })
})

const BTN =
  'inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600'
const BTN_PRIMARY = `${BTN} bg-primary-600 text-white hover:bg-primary-700`
const BTN_SECONDARY = `${BTN} border border-border bg-surface text-fg hover:bg-surface-muted`
const BTN_DANGER = `${BTN} text-danger hover:bg-danger-soft`
const STEP_BTN =
  'rounded-lg p-1.5 text-fg-muted hover:bg-surface-muted hover:text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600'
</script>

<template>
  <section
    class="flex flex-col bg-surface"
    :class="
      variant === 'panel'
        ? 'card max-h-[calc(100vh-6.5rem)]'
        : 'max-h-[88vh] w-full rounded-t-2xl border-t border-border shadow-xl'
    "
    :role="variant === 'sheet' ? 'dialog' : undefined"
    :aria-modal="variant === 'sheet' ? 'true' : undefined"
    :aria-label="
      variant === 'sheet'
        ? t('exams.questions.panel.title', { n: num })
        : t('exams.questions.panel.aria')
    "
    :data-testid="variant === 'sheet' ? 'question-sheet' : 'question-panel'"
  >
    <header class="flex items-center gap-2 border-b border-border px-4 py-2.5">
      <span class="text-sm font-semibold text-fg">{{
        t('exams.questions.panel.title', { n: num })
      }}</span>
      <span class="text-xs text-fg-muted">
        · {{ t('exams.questions.panel.position', { k: position, n: count }) }}
      </span>
      <span class="flex-1" />
      <button
        type="button"
        :class="STEP_BTN"
        :aria-label="t('exams.questions.panel.prev')"
        :disabled="position <= 1"
        data-testid="panel-prev"
        @click="emit('step', -1)"
      >
        <ChevronLeft class="h-4 w-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        :class="STEP_BTN"
        :aria-label="t('exams.questions.panel.next')"
        :disabled="position >= count"
        data-testid="panel-next"
        @click="emit('step', 1)"
      >
        <ChevronRight class="h-4 w-4" aria-hidden="true" />
      </button>
      <button
        v-if="variant === 'sheet'"
        ref="closeBtn"
        type="button"
        :class="STEP_BTN"
        :aria-label="t('exams.questions.panel.close')"
        data-testid="panel-close"
        @click="emit('close')"
      >
        <X class="h-5 w-5" aria-hidden="true" />
      </button>
    </header>

    <div class="flex-1 space-y-3 overflow-y-auto p-4" :aria-busy="loading">
      <div class="flex flex-wrap items-center gap-1.5">
        <BaseBadge :tone="STATUS_TONE[item.status]">{{
          t(`exams.status.${item.status}`)
        }}</BaseBadge>
        <BaseBadge tone="neutral">{{ t(`exams.types.${item.type}`) }}</BaseBadge>
        <BaseBadge :tone="DIFFICULTY_TONE[item.difficulty]">{{
          t(`exams.difficulty.${item.difficulty}`)
        }}</BaseBadge>
        <BaseBadge tone="neutral">{{ t('exams.points', { n: item.points }) }}</BaseBadge>
      </div>

      <template v-if="detail">
        <div data-testid="panel-content">
          <BlocksView v-if="detail.content.length" :blocks="detail.content" />
          <p v-else class="text-sm text-fg-muted">{{ t('exams.questions.noText') }}</p>
        </div>

        <ol v-if="isChoice" class="grid gap-1.5" data-testid="panel-options">
          <li
            v-for="(o, i) in detail.options"
            :key="o.id"
            class="flex items-center gap-2.5 rounded-lg border px-2.5 py-1.5 text-sm"
            :class="
              correctIds.has(o.id)
                ? 'border-success bg-success-soft text-success'
                : 'border-border text-fg'
            "
            :data-correct="correctIds.has(o.id)"
            data-testid="panel-option"
          >
            <span
              class="flex h-6 w-6 shrink-0 items-center justify-center text-xs font-semibold"
              :class="[
                item.type === 'multi' ? 'rounded' : 'rounded-full',
                correctIds.has(o.id) ? 'bg-success text-white' : 'bg-surface-muted text-fg-muted',
              ]"
              >{{ letter(i) }}</span
            >
            <span class="min-w-0 flex-1 break-words"
              ><BlocksView :blocks="o.content" inline
            /></span>
            <Check v-if="correctIds.has(o.id)" class="h-4 w-4 shrink-0" aria-hidden="true" />
          </li>
        </ol>
        <div
          v-else-if="item.type === 'short' && accepted.length"
          class="flex items-center gap-2 rounded-lg border border-success bg-success-soft px-3 py-2 text-sm text-success"
          data-testid="panel-short"
        >
          <Check class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span class="min-w-0 break-words"
            >{{ t('exams.questions.panel.correct') }}: <b>{{ accepted.join(', ') }}</b></span
          >
        </div>
        <div v-else-if="item.type === 'essay'" class="space-y-2" data-testid="panel-essay">
          <p class="rounded-lg border border-dashed border-border px-3 py-2 text-sm text-fg-muted">
            {{ t('exams.questions.panel.essayNote') }}
          </p>
          <p v-if="detail.answer?.rubric" class="text-sm text-fg">
            <span class="text-xs text-fg-muted">{{ t('exams.questions.panel.rubric') }}</span
            ><br />
            <span class="whitespace-pre-wrap break-words">{{ detail.answer.rubric }}</span>
          </p>
        </div>
      </template>
      <template v-else-if="loading">
        <Skeleton class="h-6 w-full" />
        <Skeleton class="h-6 w-3/4" />
        <Skeleton class="h-24 w-full" />
      </template>
      <template v-else>
        <p class="break-words text-base text-fg">
          {{ item.preview || t('exams.questions.noText') }}
        </p>
        <div
          v-if="failed"
          class="flex flex-wrap items-center gap-2 text-sm text-fg-muted"
          role="alert"
        >
          {{ t('exams.questions.panel.loadFailed') }}
          <button
            type="button"
            :class="BTN_SECONDARY"
            data-testid="panel-retry"
            @click="emit('retry')"
          >
            {{ t('common.retry') }}
          </button>
        </div>
      </template>

      <dl class="grid grid-cols-2 gap-x-4 gap-y-1.5 border-t border-border pt-3 text-xs">
        <dt class="text-fg-muted">{{ t('exams.questions.panel.author') }}</dt>
        <dd class="text-right text-fg">
          {{ item.isMine ? t('exams.questions.you') : item.authorName || '—' }}
        </dd>
        <dt class="text-fg-muted">{{ t('exams.questions.panel.sharing') }}</dt>
        <dd class="text-right text-fg">{{ sharingText }}</dd>
        <dt class="text-fg-muted">{{ t('exams.questions.panel.updated') }}</dt>
        <dd class="text-right tabular-nums text-fg">
          {{ formatDate(item.updatedAt) }} · v{{ item.version }}
        </dd>
      </dl>
      <p
        v-if="!item.canEdit"
        class="flex items-center gap-2 rounded-lg bg-primary-50 px-3 py-2 text-xs text-primary-700"
        data-testid="panel-readonly"
      >
        <Eye class="h-4 w-4 shrink-0" aria-hidden="true" />
        {{ t('exams.questions.panel.readOnlyNote') }}
      </p>
    </div>

    <footer
      class="border-t border-border p-3"
      :class="variant === 'sheet' ? 'grid grid-cols-2 gap-2' : 'flex flex-wrap gap-2'"
    >
      <template v-if="item.canEdit">
        <button
          type="button"
          :class="BTN_PRIMARY"
          data-testid="panel-edit"
          @click="emit('action', 'edit')"
        >
          <Pencil class="h-4 w-4" aria-hidden="true" /> {{ t('common.edit') }}
        </button>
        <button
          type="button"
          :class="BTN_SECONDARY"
          data-testid="panel-duplicate"
          @click="emit('action', 'duplicate')"
        >
          <Copy class="h-4 w-4" aria-hidden="true" /> {{ t('exams.actions.duplicate') }}
        </button>
        <button
          type="button"
          :class="BTN_SECONDARY"
          data-testid="panel-share"
          @click="emit('action', 'share')"
        >
          <Share2 class="h-4 w-4" aria-hidden="true" /> {{ t('exams.sharing.share') }}
        </button>
        <button
          v-if="item.status === 'archived'"
          type="button"
          :class="BTN_SECONDARY"
          data-testid="panel-restore"
          @click="emit('action', 'restore')"
        >
          <ArchiveRestore class="h-4 w-4" aria-hidden="true" /> {{ t('exams.actions.restore') }}
        </button>
        <button
          v-else
          type="button"
          :class="BTN_SECONDARY"
          data-testid="panel-archive"
          @click="emit('action', 'archive')"
        >
          <Archive class="h-4 w-4" aria-hidden="true" /> {{ t('exams.actions.archive') }}
        </button>
        <button
          type="button"
          :class="BTN_DANGER"
          data-testid="panel-delete"
          @click="emit('action', 'delete')"
        >
          <Trash2 class="h-4 w-4" aria-hidden="true" /> {{ t('common.delete') }}
        </button>
      </template>
      <template v-else>
        <button
          type="button"
          :class="BTN_PRIMARY"
          data-testid="panel-edit"
          @click="emit('action', 'edit')"
        >
          <Eye class="h-4 w-4" aria-hidden="true" /> {{ t('exams.questions.view') }}
        </button>
        <button
          type="button"
          :class="BTN_SECONDARY"
          data-testid="panel-duplicate"
          @click="emit('action', 'duplicate')"
        >
          <Copy class="h-4 w-4" aria-hidden="true" /> {{ t('exams.actions.duplicate') }}
        </button>
      </template>
    </footer>
  </section>
</template>
