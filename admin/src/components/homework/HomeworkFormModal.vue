<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { FileText, Paperclip, X } from 'lucide-vue-next'
import { homeworkApi } from '@/api/homework.api'
import { toApiError } from '@/api/errors'
import { journalApi, type JournalOptions } from '@/api/journal.api'
import { timetableApi } from '@/api/timetable.api'
import type { Homework, HomeworkAttachment } from '@/api/types'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseCheckbox from '@/components/ui/BaseCheckbox.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import { useToast } from '@/composables/useToast'
import { detailedErrorMessage } from '@/utils/errors'
import {
  dueLimit,
  fileSize,
  HOMEWORK_ACCEPT,
  HOMEWORK_MAX_FILES,
  HOMEWORK_TEXT_MAX,
  LESSON_BACK_DAYS,
  nextLessonDate,
  tomorrowFor,
  validateHomeworkFile,
} from '@/utils/homework'
import { todayTashkent } from '@/utils/scoring'
import { addDaysIso } from '@/utils/timetable'

/** Jurnal / bugungi dars kartasidan kelgan sinf+fan (o'rinbosar darsi `journal/options` da bo'lmasligi mumkin) */
export interface HomeworkPreset {
  classId: string
  className: string
  subjectId: string
  subjectName: string
  lessonDate?: string
}

const props = defineProps<{
  open: boolean
  homework?: Homework | null
  preset?: HomeworkPreset | null
}>()
const emit = defineEmits<{ close: []; saved: [] }>()

const { t } = useI18n()
const toast = useToast()

const options = ref<JournalOptions | null>(null)
const classId = ref('')
const subjectId = ref('')
const text = ref('')
const lessonDate = ref('')
const dueDate = ref('')
/** Foydalanuvchi muddatni o'zi tanlagan bo'lsa, dars sanasi o'zgarganda almashtirilmaydi */
const dueTouched = ref(false)
const files = ref<File[]>([])
const kept = ref<HomeworkAttachment[]>([])
const removed = ref<string[]>([])
const copyTo = ref<string[]>([])
const next = ref<string | null>(null)
const errors = ref<Record<string, string>>({})
const fileError = ref('')
const submitError = ref('')
const submitting = ref(false)
/** Yaratildi, lekin fayl/nusxa bosqichi yiqildi: qayta bosishda ikkinchi vazifa yaratilmaydi */
const created = ref<Homework | null>(null)
let seq = 0

const today = () => todayTashkent()
const editing = computed(() => !!props.homework)
const current = computed(() => props.homework ?? created.value)
const locked = computed(() => !!current.value)
const minLesson = computed(() => addDaysIso(today(), -LESSON_BACK_DAYS))

const classes = computed(
  () => options.value?.classes.filter((c) => c.subjects.some((s) => s.assigned)) ?? [],
)
const classOptions = computed(() => classes.value.map((c) => ({ value: c.id, label: c.name })))
const subjectOptions = computed(
  () =>
    classes.value
      .find((c) => c.id === classId.value)
      ?.subjects.filter((s) => s.assigned)
      .map((s) => ({ value: s.id, label: s.name })) ?? [],
)
const names = computed(() => {
  const h = props.homework
  if (h) return `${h.className} · ${h.subjectName}`
  const p = props.preset
  return p ? `${p.className} · ${p.subjectName}` : ''
})
const title = computed(() => {
  const base = t(editing.value ? 'homework.form.editTitle' : 'homework.form.title')
  return names.value ? `${base} · ${names.value}` : base
})
/** Nusxa: faqat shu fan o'qituvchiga biriktirilgan boshqa sinflar */
const copyClasses = computed(() =>
  editing.value || !subjectId.value
    ? []
    : classes.value.filter(
        (c) =>
          c.id !== classId.value && c.subjects.some((s) => s.id === subjectId.value && s.assigned),
      ),
)
const subjectName = computed(
  () =>
    props.preset?.subjectName ??
    subjectOptions.value.find((s) => s.value === subjectId.value)?.label ??
    '',
)
const fileCount = computed(() => kept.value.length + files.value.length)

const quick = computed(() => {
  if (!lessonDate.value) return []
  const list = [
    { key: 'tomorrow', date: tomorrowFor(lessonDate.value, today()) },
    { key: 'next', date: next.value },
    { key: 'week', date: addDaysIso(lessonDate.value, 7) },
  ]
  return list.filter(
    (q): q is { key: string; date: string } => !!q.date && q.date <= dueLimit(lessonDate.value),
  )
})

async function loadNext() {
  const mine = ++seq
  next.value = null
  const cid = classId.value
  const sid = subjectId.value
  const date = lessonDate.value
  if (!cid || !sid || !date) return
  try {
    const weeks = await Promise.all([
      timetableApi.myWeek(date),
      timetableApi.myWeek(addDaysIso(date, 7)),
    ])
    if (mine === seq) next.value = nextLessonDate(weeks, cid, sid, date)
  } catch {
    /* jadval yo'q: "Keyingi dars" tugmasi chiqmaydi */
  }
}

async function loadOptions() {
  try {
    options.value = await journalApi.options()
  } catch {
    options.value = null
  }
}

function reset() {
  const h = props.homework
  const p = props.preset
  classId.value = h?.classId ?? p?.classId ?? ''
  subjectId.value = h?.subjectId ?? p?.subjectId ?? ''
  text.value = h?.text ?? ''
  lessonDate.value = h?.lessonDate ?? p?.lessonDate ?? today()
  dueDate.value = h?.dueDate ?? tomorrowFor(lessonDate.value, today())
  dueTouched.value = !!h
  files.value = []
  kept.value = h ? [...h.attachments] : []
  removed.value = []
  copyTo.value = []
  errors.value = {}
  fileError.value = ''
  submitError.value = ''
  created.value = null
  next.value = null
}
watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return
    reset()
    void loadOptions()
  },
  { immediate: true },
)
watch(
  [classId, subjectId, lessonDate],
  () => {
    if (props.open) void loadNext()
  },
  { immediate: true },
)

function onClass(id: string) {
  classId.value = id
  if (!subjectOptions.value.some((s) => s.value === subjectId.value)) {
    subjectId.value = subjectOptions.value.length === 1 ? subjectOptions.value[0]!.value : ''
  }
  copyTo.value = []
}
function onSubject(id: string) {
  subjectId.value = id
  copyTo.value = []
}
function onLessonDate(v: string) {
  lessonDate.value = v
  if (v && !dueTouched.value) dueDate.value = tomorrowFor(v, today())
}
function setDue(v: string) {
  dueDate.value = v
  dueTouched.value = true
}

function addFiles(list: FileList | File[] | null | undefined) {
  fileError.value = ''
  for (const f of Array.from(list ?? [])) {
    const problem = validateHomeworkFile(f)
    if (problem) fileError.value = t(`homework.form.file.${problem}`, { name: f.name })
    else if (fileCount.value >= HOMEWORK_MAX_FILES) {
      fileError.value = t('homework.form.file.count', { n: HOMEWORK_MAX_FILES })
    } else files.value = [...files.value, f]
  }
}
function onPick(e: Event) {
  const input = e.target as HTMLInputElement
  addFiles(input.files)
  input.value = ''
}
const onDrop = (e: DragEvent) => addFiles(e.dataTransfer?.files)
function removeKept(a: HomeworkAttachment) {
  kept.value = kept.value.filter((x) => x.id !== a.id)
  removed.value = [...removed.value, a.id]
}
const removeFile = (i: number) => (files.value = files.value.filter((_, j) => j !== i))

function toggleCopy(id: string, on: boolean) {
  copyTo.value = on ? [...copyTo.value, id] : copyTo.value.filter((x) => x !== id)
}

function validate() {
  const e: Record<string, string> = {}
  const f = 'homework.form.errors'
  if (!classId.value) e.classId = t(`${f}.classRequired`)
  if (!subjectId.value) e.subjectId = t(`${f}.subjectRequired`)
  if (!text.value.trim()) e.text = t(`${f}.textRequired`)
  if (!locked.value) {
    if (!lessonDate.value) e.lessonDate = t(`${f}.dateRequired`)
    else if (lessonDate.value > today() || lessonDate.value < minLesson.value) {
      e.lessonDate = t(`${f}.lessonRange`, { n: LESSON_BACK_DAYS })
    }
  }
  if (!dueDate.value) e.dueDate = t(`${f}.dateRequired`)
  else if (dueDate.value < lessonDate.value || dueDate.value > dueLimit(lessonDate.value)) {
    e.dueDate = t(`${f}.dueRange`)
  }
  errors.value = e
  return !Object.keys(e).length
}

async function submit() {
  if (submitting.value) return
  submitError.value = ''
  if (!validate()) return
  submitting.value = true
  try {
    const body = text.value.trim()
    let doc = current.value
    if (!doc) {
      doc = await homeworkApi.create({
        classId: classId.value,
        subjectId: subjectId.value,
        lessonDate: lessonDate.value,
        dueDate: dueDate.value,
        text: body,
      })
      created.value = doc
    } else {
      const patch = {
        ...(body !== doc.text ? { text: body } : {}),
        ...(dueDate.value !== doc.dueDate ? { dueDate: dueDate.value } : {}),
      }
      if (Object.keys(patch).length) {
        doc = await homeworkApi.update(doc.id, patch)
        if (created.value) created.value = doc
      }
    }
    // Avval o'chirish: 3 ta chegarasida yangisiga joy bo'shaydi
    for (const attId of [...removed.value]) {
      await homeworkApi.removeAttachment(doc.id, attId)
      removed.value = removed.value.filter((x) => x !== attId)
    }
    for (const file of [...files.value]) {
      const saved = await homeworkApi.addAttachment(doc.id, file)
      files.value = files.value.filter((x) => x !== file)
      kept.value = saved.attachments
    }
    if (copyTo.value.length) await homeworkApi.copy(doc.id, copyTo.value)
    toast.success(t(editing.value ? 'homework.form.saved' : 'homework.form.created'))
    created.value = null
    emit('saved')
  } catch (e) {
    // 403 (masalan, bo'lim o'chirilgan): serverning aniq sababi
    const err = toApiError(e)
    submitError.value =
      err.code === 'FORBIDDEN' && err.message && !/^Request failed/.test(err.message)
        ? err.message
        : detailedErrorMessage(err, t)
  } finally {
    submitting.value = false
  }
}

/** Qisman saqlangan bo'lsa (vazifa bor, fayl yiqildi) yopilganda ro'yxat yangilanadi */
function close() {
  if (submitting.value) return
  if (created.value) emit('saved')
  else emit('close')
}
</script>

<template>
  <BaseModal :open="open" :title="title" size="lg" persistent @close="close">
    <form class="space-y-4" novalidate data-testid="homework-form" @submit.prevent="submit">
      <div v-if="!editing && !preset" class="grid gap-3 sm:grid-cols-2">
        <BaseSelect
          :model-value="classId"
          :options="classOptions"
          :label="t('homework.form.class')"
          :placeholder="t('homework.form.choose')"
          :error="errors.classId"
          :disabled="locked"
          data-testid="homework-class"
          @update:model-value="onClass"
        />
        <BaseSelect
          :model-value="subjectId"
          :options="subjectOptions"
          :label="t('homework.form.subject')"
          :placeholder="t('homework.form.choose')"
          :error="errors.subjectId"
          :disabled="locked"
          data-testid="homework-subject"
          @update:model-value="onSubject"
        />
      </div>

      <div>
        <label for="homework-text" class="mb-1.5 block text-sm font-medium text-fg">
          {{ t('homework.form.text') }}
        </label>
        <textarea
          id="homework-text"
          v-model="text"
          rows="4"
          :maxlength="HOMEWORK_TEXT_MAX"
          :aria-invalid="!!errors.text"
          class="block w-full resize-y rounded-lg border bg-surface px-3 py-2 text-sm text-fg focus:border-primary-500"
          :class="errors.text ? 'border-danger' : 'border-border'"
          data-testid="homework-text"
        />
        <div class="mt-1 flex justify-between gap-2 text-xs">
          <p class="text-danger" role="alert">{{ errors.text }}</p>
          <p class="text-fg-muted" data-testid="homework-counter">
            {{ text.length }} / {{ HOMEWORK_TEXT_MAX }}
          </p>
        </div>
      </div>

      <div class="grid gap-3 sm:grid-cols-2">
        <BaseInput
          :model-value="lessonDate"
          type="date"
          :min="minLesson"
          :max="today()"
          :disabled="locked"
          :label="t('homework.form.lessonDate')"
          :error="errors.lessonDate"
          data-testid="homework-lesson-date"
          @update:model-value="onLessonDate"
        />
        <BaseInput
          :model-value="dueDate"
          type="date"
          :min="lessonDate"
          :max="lessonDate ? dueLimit(lessonDate) : undefined"
          :label="t('homework.form.dueDate')"
          :error="errors.dueDate"
          data-testid="homework-due-date"
          @update:model-value="setDue"
        />
      </div>
      <div
        v-if="quick.length"
        class="flex flex-wrap gap-2"
        role="group"
        :aria-label="t('homework.form.quickLabel')"
      >
        <button
          v-for="q in quick"
          :key="q.key"
          type="button"
          class="min-h-9 rounded-full border px-3 text-sm"
          :class="
            dueDate === q.date
              ? 'border-primary-500 bg-primary-100 text-primary-700'
              : 'border-border text-fg-muted hover:bg-surface-muted'
          "
          :aria-pressed="dueDate === q.date"
          :data-testid="`homework-quick-${q.key}`"
          @click="setDue(q.date)"
        >
          {{ t(`homework.form.quick.${q.key}`) }}
        </button>
      </div>

      <fieldset class="space-y-2">
        <legend class="mb-1.5 text-sm font-medium text-fg">
          {{ t('homework.form.files', { n: HOMEWORK_MAX_FILES }) }}
        </legend>
        <label
          v-if="fileCount < HOMEWORK_MAX_FILES"
          class="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-border px-3 py-3 text-center text-sm text-fg-muted focus-within:border-primary-500 hover:bg-surface-muted"
          @dragover.prevent
          @drop.prevent="onDrop"
        >
          <Paperclip class="h-4 w-4 shrink-0" aria-hidden="true" />
          {{ t('homework.form.drop') }}
          <input
            type="file"
            class="sr-only"
            multiple
            :accept="HOMEWORK_ACCEPT"
            data-testid="homework-file-input"
            @change="onPick"
          />
        </label>
        <ul class="space-y-1">
          <li
            v-for="a in kept"
            :key="a.id"
            class="flex items-center gap-2 rounded-lg border border-border px-2 py-1.5 text-sm"
            data-testid="homework-kept-file"
          >
            <FileText class="h-4 w-4 shrink-0 text-fg-muted" aria-hidden="true" />
            <span class="min-w-0 flex-1 truncate">{{ a.name }}</span>
            <span class="text-xs text-fg-muted">{{ fileSize(a.size) }}</span>
            <button
              type="button"
              class="flex h-8 w-8 items-center justify-center rounded text-fg-muted hover:text-danger"
              :aria-label="t('homework.form.removeFile', { name: a.name })"
              @click="removeKept(a)"
            >
              <X class="h-4 w-4" />
            </button>
          </li>
          <li
            v-for="(f, i) in files"
            :key="`${f.name}-${i}`"
            class="flex items-center gap-2 rounded-lg border border-border px-2 py-1.5 text-sm"
            data-testid="homework-new-file"
          >
            <FileText class="h-4 w-4 shrink-0 text-fg-muted" aria-hidden="true" />
            <span class="min-w-0 flex-1 truncate">{{ f.name }}</span>
            <span class="text-xs text-fg-muted">{{ fileSize(f.size) }}</span>
            <button
              type="button"
              class="flex h-8 w-8 items-center justify-center rounded text-fg-muted hover:text-danger"
              :aria-label="t('homework.form.removeFile', { name: f.name })"
              @click="removeFile(i)"
            >
              <X class="h-4 w-4" />
            </button>
          </li>
        </ul>
        <p
          v-if="fileError"
          class="text-xs text-danger"
          role="alert"
          data-testid="homework-file-error"
        >
          {{ fileError }}
        </p>
      </fieldset>

      <fieldset v-if="copyClasses.length" class="space-y-1.5" data-testid="homework-copy">
        <legend class="mb-1.5 text-sm font-medium text-fg">{{ t('homework.form.copy') }}</legend>
        <BaseCheckbox
          v-for="c in copyClasses"
          :key="c.id"
          :model-value="copyTo.includes(c.id)"
          :label="`${c.name} · ${subjectName}`"
          :data-testid="`homework-copy-${c.id}`"
          @update:model-value="toggleCopy(c.id, $event)"
        />
      </fieldset>

      <p class="text-xs text-fg-muted">{{ t('homework.form.rules') }}</p>

      <p
        v-if="submitError"
        class="whitespace-pre-line rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger"
        role="alert"
        data-testid="homework-error"
      >
        <template v-if="created">{{ t('homework.form.partial') }} </template>{{ submitError }}
      </p>
    </form>
    <template #footer>
      <BaseButton variant="secondary" data-testid="homework-cancel" @click="close">
        {{ t('homework.form.cancel') }}
      </BaseButton>
      <BaseButton :loading="submitting" data-testid="homework-submit" @click="submit">
        {{ t('homework.form.save') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
