<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { CalendarDays, ChevronLeft, ChevronRight, FileSpreadsheet, Plus } from 'lucide-vue-next'
import { toApiError, type ApiError } from '@/api/errors'
import { parentEventsApi } from '@/api/parentEvents.api'
import type { ParentEvent, ParentEventDetail, RsvpItem } from '@/api/types'
import ParentEventModal from '@/components/parents/ParentEventModal.vue'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { useConfirm } from '@/composables/useConfirm'
import { useToast } from '@/composables/useToast'
import { detailedErrorMessage, errorMessage, exportErrorMessage } from '@/utils/errors'
import { currentMonth, shiftMonth, tashkentParts } from '@/utils/parentEvents'

const { t } = useI18n()
const toast = useToast()
const { confirm } = useConfirm()

const month = ref(currentMonth())
const rows = ref<ParentEvent[]>([])
const loading = ref(true)
const error = ref<ApiError | null>(null)
const selectedId = ref<string | null>(null)
const detail = ref<ParentEventDetail | null>(null)
const detailLoading = ref(false)
const detailError = ref<ApiError | null>(null)
const exporting = ref(false)
let seq = 0
let detailSeq = 0

async function load() {
  const current = ++seq
  loading.value = true
  error.value = null
  try {
    const list = await parentEventsApi.list(month.value)
    if (current !== seq) return
    rows.value = list
    const keep = list.find((e) => e.id === selectedId.value) ?? list[0]
    void select(keep?.id ?? null)
  } catch (e) {
    if (current !== seq) return
    rows.value = []
    void select(null)
    error.value = toApiError(e)
  } finally {
    if (current === seq) loading.value = false
  }
}

async function select(id: string | null) {
  const current = ++detailSeq
  selectedId.value = id
  if (detail.value?.id !== id) detail.value = null
  detailError.value = null
  if (!id) return
  detailLoading.value = true
  try {
    const d = await parentEventsApi.get(id)
    if (current === detailSeq) detail.value = d
  } catch (e) {
    if (current === detailSeq) detailError.value = toApiError(e)
  } finally {
    if (current === detailSeq) detailLoading.value = false
  }
}

function move(n: number) {
  month.value = shiftMonth(month.value, n)
  void load()
}
onMounted(load)

const monthLabel = computed(() => {
  const [y, m] = month.value.split('-')
  return `${t(`parents.events.months.${Number(m) - 1}`)} ${y}`
})

/** "27.12, 10:00" (Toshkent) */
function when(iso: string): string {
  const p = tashkentParts(iso)
  return `${p.date.slice(8)}.${p.date.slice(5, 7)}, ${p.time}`
}
const fullWhen = (e: ParentEvent) => `${when(e.startsAt)}–${tashkentParts(e.endsAt).time}`
function audienceText(e: ParentEvent): string {
  const { type, classes, students } = e.audience
  if (type === 'school') return t('parents.announcements.audienceType.school')
  if (type === 'students') {
    return t('parents.announcements.audienceStudents', { n: students.length })
  }
  return classes.map((c) => c.name ?? '?').join(', ')
}
const rowMeta = (e: ParentEvent) =>
  [when(e.startsAt), e.place || audienceText(e), t(`parents.events.kind.${e.kind}`)]
    .filter(Boolean)
    .join(' · ')

const editable = computed(
  () =>
    !!detail.value &&
    detail.value.status === 'active' &&
    Date.parse(detail.value.startsAt) > Date.now(),
)
const cancellable = computed(
  () =>
    !!detail.value &&
    detail.value.status === 'active' &&
    Date.parse(detail.value.endsAt) > Date.now(),
)

const stats = computed(() => detail.value?.rsvpStats ?? null)
const people = computed<(RsvpItem & { className: string })[]>(
  () =>
    stats.value?.classes.flatMap((c) => c.items.map((i) => ({ ...i, className: c.name }))) ?? [],
)
const share = (part: number, c: { yes: number; no: number; noAnswer: number }) => {
  const total = c.yes + c.no + c.noAnswer
  return total ? `${Math.round((part / total) * 100)}%` : '0%'
}
const answerClass = (a: RsvpItem['answer']) =>
  a === 'yes' ? 'text-success' : a === 'no' ? 'text-danger' : 'text-fg-muted'

// --- yaratish / tahrirlash ---
const modalOpen = ref(false)
const editing = ref<ParentEvent | null>(null)
function openModal(event: ParentEvent | null) {
  editing.value = event
  modalOpen.value = true
}
function onSaved(saved: ParentEvent) {
  modalOpen.value = false
  selectedId.value = saved.id
  month.value = tashkentParts(saved.startsAt).date.slice(0, 7)
  void load()
}

async function cancelEvent() {
  const e = detail.value
  if (!e) return
  const ok = await confirm({
    title: t('parents.events.cancelConfirm.title'),
    message: t('parents.events.cancelConfirm.message', { title: e.title }),
    confirmText: t('parents.events.cancelConfirm.confirm'),
    cancelText: t('parents.events.cancelConfirm.back'),
    variant: 'danger',
  })
  if (!ok) return
  try {
    await parentEventsApi.cancel(e.id)
    toast.success(t('parents.events.cancelConfirm.done'))
  } catch (err) {
    toast.error(detailedErrorMessage(toApiError(err), t))
  }
  await load()
}

async function exportExcel() {
  if (!selectedId.value || exporting.value) return
  exporting.value = true
  try {
    await parentEventsApi.exportExcel(selectedId.value)
  } catch (e) {
    toast.error(exportErrorMessage(toApiError(e), t))
  } finally {
    exporting.value = false
  }
}
</script>

<template>
  <section :aria-label="t('parents.events.title')">
    <div class="mb-3 flex flex-wrap justify-end gap-2">
      <BaseButton
        variant="secondary"
        :disabled="!selectedId"
        :loading="exporting"
        data-testid="event-excel"
        @click="exportExcel"
      >
        <FileSpreadsheet class="h-4 w-4" aria-hidden="true" /> {{ t('parents.events.excel') }}
      </BaseButton>
      <BaseButton data-testid="event-new" @click="openModal(null)">
        <Plus class="h-4 w-4" aria-hidden="true" /> {{ t('parents.events.new') }}
      </BaseButton>
    </div>

    <div class="grid items-start gap-4 lg:grid-cols-2">
      <div class="card min-w-0 p-4">
        <div class="mb-3 flex items-center justify-between gap-2">
          <BaseButton
            variant="secondary"
            :aria-label="t('parents.events.prevMonth')"
            data-testid="month-prev"
            @click="move(-1)"
          >
            <ChevronLeft class="h-4 w-4" aria-hidden="true" />
          </BaseButton>
          <h2 class="font-semibold text-fg" data-testid="month-label">{{ monthLabel }}</h2>
          <BaseButton
            variant="secondary"
            :aria-label="t('parents.events.nextMonth')"
            data-testid="month-next"
            @click="move(1)"
          >
            <ChevronRight class="h-4 w-4" aria-hidden="true" />
          </BaseButton>
        </div>

        <EmptyState
          v-if="error"
          :title="t('parents.events.loadFailed')"
          :description="errorMessage(error, t)"
        >
          <BaseButton variant="secondary" @click="load()">{{ t('common.retry') }}</BaseButton>
        </EmptyState>
        <div v-else-if="loading" class="space-y-2">
          <Skeleton v-for="i in 3" :key="i" class="h-16 w-full" />
        </div>
        <EmptyState
          v-else-if="!rows.length"
          :icon="CalendarDays"
          :title="t('parents.events.empty')"
          :description="t('parents.events.emptyText')"
        />
        <ul v-else class="space-y-2">
          <li v-for="e in rows" :key="e.id">
            <button
              type="button"
              class="flex w-full items-start justify-between gap-3 rounded-lg border p-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
              :class="
                selectedId === e.id
                  ? 'border-primary-500 bg-primary-100/40'
                  : 'border-border hover:bg-surface-muted'
              "
              :aria-pressed="selectedId === e.id"
              :data-testid="`event-row-${e.id}`"
              @click="select(e.id)"
            >
              <span class="min-w-0">
                <span class="block font-medium text-fg [overflow-wrap:anywhere]">{{
                  e.title
                }}</span>
                <span class="block text-xs text-fg-muted [overflow-wrap:anywhere]">{{
                  rowMeta(e)
                }}</span>
              </span>
              <span class="shrink-0 text-right text-xs text-fg-muted">
                <BaseBadge v-if="e.status === 'cancelled'" tone="danger">
                  {{ t('parents.events.cancelled') }}
                </BaseBadge>
                <template v-else-if="e.rsvp">
                  {{ t('parents.events.counts', { yes: e.answers.yes, no: e.answers.no }) }}
                </template>
                <template v-else>{{ t('parents.events.noRsvp') }}</template>
              </span>
            </button>
          </li>
        </ul>
      </div>

      <div class="card min-w-0 p-4" data-testid="event-detail" :aria-busy="detailLoading">
        <p v-if="detailError" class="text-sm text-danger" role="alert">
          {{ errorMessage(detailError, t) }}
          <button type="button" class="ml-1 underline" @click="select(selectedId)">
            {{ t('common.retry') }}
          </button>
        </p>
        <Skeleton v-else-if="detailLoading && !detail" class="h-40 w-full" />
        <p v-else-if="!detail" class="text-sm text-fg-muted">
          {{ t('parents.events.selectHint') }}
        </p>
        <template v-else>
          <div class="flex flex-wrap items-center gap-2">
            <h3 class="text-base font-semibold text-fg [overflow-wrap:anywhere]">
              {{ detail.title }}
            </h3>
            <BaseBadge v-if="detail.status === 'cancelled'" tone="danger">
              {{ t('parents.events.cancelled') }}
            </BaseBadge>
          </div>
          <p class="mt-1 text-xs text-fg-muted [overflow-wrap:anywhere]">
            {{ [fullWhen(detail), detail.place, audienceText(detail)].filter(Boolean).join(' · ') }}
            <template v-if="detail.rsvp && detail.rsvpUntil">
              · {{ t('parents.events.deadline', { when: when(detail.rsvpUntil) }) }}
            </template>
            <template v-if="detail.createdByName">
              · {{ t('parents.events.createdBy', { name: detail.createdByName }) }}
            </template>
          </p>
          <p
            v-if="detail.description"
            class="mt-2 whitespace-pre-line text-sm text-fg [overflow-wrap:anywhere]"
          >
            {{ detail.description }}
          </p>

          <p v-if="!detail.rsvp" class="mt-3 text-sm text-fg-muted" data-testid="event-no-rsvp">
            {{ t('parents.events.noRsvp') }}
          </p>
          <template v-else-if="stats">
            <dl class="mt-3 grid grid-cols-3 gap-2 text-center">
              <div
                v-for="k in ['yes', 'no', 'noAnswer'] as const"
                :key="k"
                class="rounded-lg bg-surface-muted p-2"
                :data-testid="`event-kpi-${k}`"
              >
                <dd class="text-xl font-semibold text-fg">{{ stats[k] }}</dd>
                <dt class="text-xs text-fg-muted">{{ t(`parents.events.kpi.${k}`) }}</dt>
              </div>
            </dl>

            <p v-if="!stats.classes.length" class="mt-3 text-sm text-fg-muted">
              {{ t('parents.events.noParents') }}
            </p>
            <template v-else>
              <table class="mt-3 w-full text-sm">
                <caption class="sr-only">
                  {{
                    t('parents.events.classTable')
                  }}
                </caption>
                <thead class="text-left text-xs text-fg-muted">
                  <tr>
                    <th class="py-1 pr-2 font-medium">{{ t('parents.events.colClass') }}</th>
                    <th class="w-full py-1 pr-2 font-medium">
                      {{ t('parents.events.colAnswers') }}
                    </th>
                    <th class="whitespace-nowrap py-1 font-medium">
                      {{ t('parents.events.colCounts') }}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="c in stats.classes"
                    :key="c.id"
                    class="border-t border-border"
                    :data-testid="`event-class-${c.id}`"
                  >
                    <td class="whitespace-nowrap py-1.5 pr-2 text-fg">{{ c.name }}</td>
                    <td class="py-1.5 pr-2">
                      <div
                        class="flex h-2 overflow-hidden rounded-full bg-surface-muted"
                        aria-hidden="true"
                      >
                        <span class="bg-success" :style="{ width: share(c.yes, c) }" />
                        <span class="bg-danger" :style="{ width: share(c.no, c) }" />
                      </div>
                    </td>
                    <td class="whitespace-nowrap py-1.5 text-fg">
                      {{ c.yes }} / {{ c.no }} / {{ c.noAnswer }}
                    </td>
                  </tr>
                </tbody>
              </table>

              <p class="mt-3 text-xs text-fg-muted">{{ t('parents.events.list') }}</p>
              <div class="max-h-72 overflow-y-auto">
                <table class="w-full text-sm">
                  <thead class="sr-only">
                    <tr>
                      <th>{{ t('parents.events.colParent') }}</th>
                      <th>{{ t('parents.events.colAnswer') }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="(p, i) in people"
                      :key="i"
                      class="border-t border-border"
                      data-testid="event-person"
                    >
                      <td class="py-1.5 pr-2 text-fg [overflow-wrap:anywhere]">
                        {{ p.parentName }} · {{ p.childName }}
                        <span class="text-xs text-fg-muted">{{ p.className }}</span>
                      </td>
                      <td class="py-1.5 text-right" :class="answerClass(p.answer)">
                        {{ t(`parents.events.answer.${p.answer ?? 'none'}`) }}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </template>
          </template>

          <div v-if="editable || cancellable" class="mt-4 flex flex-wrap gap-2">
            <BaseButton
              v-if="editable"
              variant="secondary"
              data-testid="event-edit"
              @click="openModal(detail)"
            >
              {{ t('parents.events.edit') }}
            </BaseButton>
            <BaseButton
              v-if="cancellable"
              variant="secondary"
              class="!text-danger"
              data-testid="event-cancel"
              @click="cancelEvent"
            >
              {{ t('parents.events.cancel') }}
            </BaseButton>
          </div>
        </template>
      </div>
    </div>

    <ParentEventModal
      :open="modalOpen"
      :event="editing"
      @close="modalOpen = false"
      @saved="onSaved"
    />
  </section>
</template>
