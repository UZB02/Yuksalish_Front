<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  Image as ImageIcon,
  Paperclip,
  Plus,
} from 'lucide-vue-next'
import { homeworkApi } from '@/api/homework.api'
import { journalApi, type JournalOptions } from '@/api/journal.api'
import type { Homework, HomeworkAttachment } from '@/api/types'
import NeedsSchool from '@/components/domain/NeedsSchool.vue'
import HomeworkFormModal from '@/components/homework/HomeworkFormModal.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { useConfirm } from '@/composables/useConfirm'
import { useNeedsSchool } from '@/composables/useNeedsSchool'
import { useToast } from '@/composables/useToast'
import { PERMISSIONS } from '@/constants/permissions'
import { useAuthStore } from '@/stores/auth'
import { useHomeworkFlagStore } from '@/stores/homeworkFlag'
import { useSchoolContextStore } from '@/stores/school-context'
import { detailedErrorMessage, errorMessage, exportErrorMessage } from '@/utils/errors'
import { formatDate } from '@/utils/format'
import { fileSize } from '@/utils/homework'
import { todayTashkent } from '@/utils/scoring'
import { addDaysIso, mondayOf } from '@/utils/timetable'
import HomeworkReportPanel from './HomeworkReportPanel.vue'

const { t } = useI18n()
const auth = useAuthStore()
const flag = useHomeworkFlagStore()
const schoolCtx = useSchoolContextStore()
const needsSchool = useNeedsSchool()
const toast = useToast()
const { confirm } = useConfirm()

const isTeacher = computed(() => auth.user?.role === 'teacher')
const canCreate = computed(
  () => flag.enabled && isTeacher.value && auth.hasPermission(PERMISSIONS.HOMEWORK_CREATE),
)
const canReport = computed(() => !isTeacher.value && auth.hasPermission(PERMISSIONS.HOMEWORK_VIEW))
const tab = ref<'week' | 'report'>('week')
const TABS = ['week', 'report'] as const

const week = ref(mondayOf(todayTashkent()))
const classId = ref('')
const subjectId = ref('')
const options = ref<JournalOptions | null>(null)
const items = ref<Homework[]>([])
const loading = ref(true)
const error = ref('')
let seq = 0

async function load() {
  const mine = ++seq
  loading.value = true
  error.value = ''
  try {
    const r = await homeworkApi.list({
      week: week.value,
      classId: classId.value,
      subjectId: subjectId.value,
    })
    if (mine === seq) items.value = r.items
  } catch (e) {
    if (mine !== seq) return
    items.value = []
    error.value = errorMessage(e, t)
  } finally {
    if (mine === seq) loading.value = false
  }
}

async function loadOptions() {
  try {
    options.value = await journalApi.options()
  } catch {
    options.value = null // filtrlarsiz ham ro'yxat ishlaydi
  }
}

function init() {
  if (needsSchool.value) return
  void loadOptions()
  void load()
}
onMounted(init)
watch(
  () => schoolCtx.schoolId,
  () => {
    seq++
    items.value = []
    options.value = null
    classId.value = ''
    subjectId.value = ''
    init()
  },
)

const classOptions = computed(() => [
  { value: '', label: t('homework.allClasses') },
  ...(options.value?.classes.map((c) => ({ value: c.id, label: c.name })) ?? []),
])
const subjectOptions = computed(() => {
  const list = options.value?.classes.filter((c) => !classId.value || c.id === classId.value) ?? []
  const by = new Map(list.flatMap((c) => c.subjects.map((s) => [s.id, s.name] as const)))
  return [
    { value: '', label: t('homework.allSubjects') },
    ...[...by]
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  ]
})
function setClass(v: string) {
  classId.value = v
  if (!subjectOptions.value.some((s) => s.value === subjectId.value)) subjectId.value = ''
  void load()
}
function setSubject(v: string) {
  subjectId.value = v
  void load()
}
function move(n: number) {
  week.value = addDaysIso(week.value, n * 7)
  void load()
}

const weekLabel = computed(
  () =>
    `${formatDate(week.value).slice(0, 5)} – ${formatDate(addDaysIso(week.value, 5)).slice(0, 5)}`,
)
/** Du–Sh; yakshanba faqat vazifa bo'lsa. Kartalar topshirish muddati bo'yicha */
const days = computed(() =>
  Array.from({ length: 7 }, (_, i) => {
    const date = addDaysIso(week.value, i)
    return { i, date, items: items.value.filter((h) => h.dueDate === date) }
  }).filter((d) => d.i < 6 || d.items.length),
)
const mine = (h: Homework) => h.teacherId === auth.user?.id
const preview = (h: Homework) => (h.text.length > 60 ? `${h.text.slice(0, 60)}…` : h.text)
/** Bir sinf tanlanganda kartada sinf nomi takrorlanmaydi */
const cardTitle = (h: Homework) =>
  [classId.value ? '' : h.className, h.subjectName, mine(h) ? '' : h.teacherName]
    .filter(Boolean)
    .join(' · ')

// ---------- Tafsilot ----------
const selected = ref<Homework | null>(null)
const busy = ref(false)

async function remove() {
  const h = selected.value
  if (!h || busy.value) return
  const ok = await confirm({
    title: t('homework.delete.title'),
    message: t('homework.delete.text', { name: `${h.className} · ${h.subjectName}` }),
    confirmText: t('homework.delete.action'),
    variant: 'danger',
  })
  if (!ok) return
  busy.value = true
  try {
    await homeworkApi.remove(h.id)
    toast.success(t('homework.delete.done'))
    selected.value = null
    await load()
  } catch (e) {
    toast.error(detailedErrorMessage(e, t))
  } finally {
    busy.value = false
  }
}

async function download(h: Homework, a: HomeworkAttachment) {
  try {
    await homeworkApi.download(h.id, a.id, a.name)
  } catch (e) {
    toast.error(exportErrorMessage(e, t))
  }
}

// ---------- Forma ----------
const formOpen = ref(false)
const editing = ref<Homework | null>(null)
function openForm(h: Homework | null) {
  editing.value = h
  selected.value = null
  formOpen.value = true
}
function onSaved() {
  formOpen.value = false
  void load()
}
</script>

<template>
  <PageHeader :title="t('homework.title')">
    <template v-if="!needsSchool && canCreate" #actions>
      <BaseButton data-testid="homework-new" @click="openForm(null)">
        <Plus class="h-4 w-4" aria-hidden="true" /> {{ t('homework.new') }}
      </BaseButton>
    </template>
  </PageHeader>
  <NeedsSchool v-if="needsSchool" />
  <template v-else>
    <div
      v-if="canReport"
      class="mb-4 flex gap-1 overflow-x-auto"
      role="tablist"
      :aria-label="t('homework.tabs.label')"
    >
      <button
        v-for="x in TABS"
        :key="x"
        type="button"
        role="tab"
        :aria-selected="tab === x"
        class="rounded-lg px-3 py-2 text-sm font-medium"
        :class="
          tab === x ? 'bg-primary-100 text-primary-700' : 'text-fg-muted hover:bg-surface-muted'
        "
        :data-testid="`homework-tab-${x}`"
        @click="tab = x"
      >
        {{ t(`homework.tabs.${x}`) }}
      </button>
    </div>

    <HomeworkReportPanel v-if="canReport && tab === 'report'" :key="schoolCtx.schoolId ?? ''" />

    <template v-else>
      <div class="mb-4 flex flex-wrap items-center gap-2">
        <BaseSelect
          class="w-full sm:w-44"
          :model-value="classId"
          :options="classOptions"
          :aria-label="t('homework.form.class')"
          data-testid="filter-class"
          @update:model-value="setClass"
        />
        <BaseSelect
          class="w-full sm:w-52"
          :model-value="subjectId"
          :options="subjectOptions"
          :aria-label="t('homework.form.subject')"
          data-testid="filter-subject"
          @update:model-value="setSubject"
        />
        <div class="flex items-center gap-1 rounded-lg border border-border bg-surface">
          <button
            type="button"
            class="flex h-10 w-10 items-center justify-center text-fg-muted hover:text-fg"
            :aria-label="t('homework.prevWeek')"
            data-testid="week-prev"
            @click="move(-1)"
          >
            <ChevronLeft class="h-5 w-5" />
          </button>
          <span class="text-sm font-medium text-fg" aria-live="polite" data-testid="week-label">
            {{ weekLabel }}
          </span>
          <button
            type="button"
            class="flex h-10 w-10 items-center justify-center text-fg-muted hover:text-fg"
            :aria-label="t('homework.nextWeek')"
            data-testid="week-next"
            @click="move(1)"
          >
            <ChevronRight class="h-5 w-5" />
          </button>
        </div>
      </div>

      <p
        v-if="flag.disabled"
        class="mb-3 rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning"
        role="status"
        data-testid="homework-off"
      >
        <strong>{{ t('homework.off.title') }}.</strong> {{ t('homework.off.text') }}
      </p>

      <div v-if="loading" class="space-y-2" data-testid="homework-loading">
        <Skeleton v-for="i in 3" :key="i" class="h-20 w-full" />
      </div>
      <div v-else-if="error" class="card" data-testid="homework-load-error">
        <EmptyState :icon="AlertCircle" :title="t('homework.loadFailed')" :description="error">
          <BaseButton variant="secondary" @click="load">{{ t('common.retry') }}</BaseButton>
        </EmptyState>
      </div>
      <div v-else-if="flag.disabled && !items.length" class="card">
        <EmptyState :title="t('homework.off.title')" :description="t('homework.off.text')" />
      </div>
      <template v-else>
        <div class="grid gap-2 md:grid-cols-3 xl:grid-cols-6" data-testid="homework-week">
          <section
            v-for="d in days"
            :key="d.date"
            class="rounded-xl border border-border bg-surface p-2 xl:min-h-40"
            :aria-label="`${t(`journal.weekdayLong.${d.i + 1}`)}, ${formatDate(d.date)}`"
            :data-testid="`day-${d.date}`"
          >
            <h2 class="mb-2 text-xs font-semibold text-fg-muted">
              {{ t(`homework.weekdays.${d.i}`) }} · {{ Number(d.date.slice(8)) }}
            </h2>
            <ul class="space-y-1.5">
              <li v-for="h in d.items" :key="h.id">
                <button
                  type="button"
                  class="block w-full rounded-lg border-l-4 p-2 text-left text-xs"
                  :class="
                    mine(h) ? 'border-primary-600 bg-primary-50' : 'border-border bg-surface-muted'
                  "
                  data-testid="homework-card"
                  :data-mine="mine(h)"
                  @click="selected = h"
                >
                  <span class="block font-medium text-fg">{{ cardTitle(h) }}</span>
                  <span class="mt-0.5 block text-fg-muted [overflow-wrap:anywhere]">
                    {{ preview(h) }}
                  </span>
                  <span
                    v-if="h.attachments.length"
                    class="mt-1 inline-flex items-center gap-1 text-fg-muted"
                  >
                    <component
                      :is="h.attachments.every((a) => a.kind === 'image') ? ImageIcon : Paperclip"
                      class="h-3 w-3"
                      aria-hidden="true"
                    />
                    {{ t('homework.fileCount', { n: h.attachments.length }) }}
                  </span>
                </button>
              </li>
            </ul>
          </section>
        </div>
        <p v-if="!items.length" class="mt-3 text-sm text-fg-muted" data-testid="homework-empty">
          {{ t('homework.empty') }}
        </p>
        <p class="mt-3 text-xs text-fg-muted">
          {{ t(isTeacher ? 'homework.legendTeacher' : 'homework.legendAdmin') }}
        </p>
      </template>
    </template>
  </template>

  <BaseModal
    :open="!!selected"
    :title="selected ? `${selected.className} · ${selected.subjectName}` : ''"
    @close="selected = null"
  >
    <div v-if="selected" class="space-y-3 text-sm" data-testid="homework-detail">
      <p class="text-fg-muted">
        {{ selected.teacherName }} ·
        {{ t('homework.detail.lesson', { date: formatDate(selected.lessonDate) }) }} ·
        {{ t('homework.detail.due', { date: formatDate(selected.dueDate) }) }}
        <template v-if="selected.editedAt"> · {{ t('homework.detail.edited') }}</template>
      </p>
      <p class="whitespace-pre-line text-fg [overflow-wrap:anywhere]">{{ selected.text }}</p>
      <ul v-if="selected.attachments.length" class="space-y-1">
        <li v-for="a in selected.attachments" :key="a.id">
          <button
            type="button"
            class="flex w-full items-center gap-2 rounded-lg border border-border px-3 py-2 text-left hover:bg-surface-muted"
            :aria-label="t('homework.detail.download', { name: a.name })"
            data-testid="homework-download"
            @click="download(selected, a)"
          >
            <Download class="h-4 w-4 shrink-0 text-fg-muted" aria-hidden="true" />
            <span class="min-w-0 flex-1 truncate">{{ a.name }}</span>
            <span class="text-xs text-fg-muted">{{ fileSize(a.size) }}</span>
          </button>
        </li>
      </ul>
    </div>
    <template v-if="selected && ((selected.canEdit && flag.enabled) || selected.canDelete)" #footer>
      <BaseButton
        v-if="selected.canDelete"
        variant="danger"
        :loading="busy"
        data-testid="homework-delete"
        @click="remove"
      >
        {{ t('homework.delete.action') }}
      </BaseButton>
      <BaseButton
        v-if="selected.canEdit && flag.enabled"
        data-testid="homework-edit"
        @click="openForm(selected)"
      >
        {{ t('homework.detail.edit') }}
      </BaseButton>
    </template>
  </BaseModal>

  <HomeworkFormModal
    :open="formOpen"
    :homework="editing"
    @close="formOpen = false"
    @saved="onSaved"
  />
</template>
