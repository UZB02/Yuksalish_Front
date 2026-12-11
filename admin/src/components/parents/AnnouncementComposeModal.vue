<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { X } from 'lucide-vue-next'
import { toApiError } from '@/api/errors'
import { classesApi } from '@/api/classes.api'
import { parentAnnouncementsApi } from '@/api/parentAnnouncements.api'
import { studentsApi } from '@/api/students.api'
import type {
  AnnouncementAudiencePayload,
  AnnouncementAudienceType,
  AnnouncementImportance,
  AnnouncementPayload,
  AnnouncementPreview,
  SchoolClass,
  Student,
} from '@/api/types'
import AnnouncementImagePicker, {
  type ReadyImage,
} from '@/components/parents/AnnouncementImagePicker.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import { useConfirm } from '@/composables/useConfirm'
import { useBrandingStore } from '@/stores/branding'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import { ANNOUNCE_BODY_MAX, ANNOUNCE_TITLE_MAX, expiresAtFromDate } from '@/utils/announcements'
import { detailedErrorMessage } from '@/utils/errors'
import { formatBytes } from '@/utils/importFile'
import { PERMISSIONS } from '@/constants/permissions'

const props = withDefaults(defineProps<{ open: boolean; previewDelayMs?: number }>(), {
  previewDelayMs: 400,
})
const emit = defineEmits<{ close: []; created: [] }>()

const { t } = useI18n()
const toast = useToast()
const { confirm } = useConfirm()
const auth = useAuthStore()
const branding = useBrandingStore()

/** Butun maktab / istalgan sinf: faqat `parents.announce` (teacher roli bundan mustasno: faqat o'z sinflari) */
const fullScope = computed(
  () => auth.role !== 'teacher' && auth.hasPermission(PERMISSIONS.PARENTS_ANNOUNCE),
)
const audienceTypes = computed<AnnouncementAudienceType[]>(() =>
  fullScope.value ? ['school', 'classes', 'students'] : ['classes', 'students'],
)

// --- forma holati ---
const audienceType = ref<AnnouncementAudienceType>('school')
const classIds = ref<string[]>([])
const pickedStudents = ref<{ id: string; name: string; className: string }[]>([])
const title = ref('')
const body = ref('')
const importance = ref<AnnouncementImportance>('normal')
const expiresDate = ref('')
const errors = ref<Record<string, string>>({})
const submitError = ref('')
const submitting = ref(false)

// --- rasmlar ---
const picker = ref<InstanceType<typeof AnnouncementImagePicker> | null>(null)
const images = ref<ReadyImage[]>([])
const imageState = ref({ busy: false, hasError: false })
const imagesSize = computed(() => images.value.reduce((sum, i) => sum + i.size, 0))

// --- sinflar ---
const allClasses = ref<SchoolClass[]>([])
const classesLoaded = ref(false)
const allowedClasses = computed(() =>
  fullScope.value
    ? allClasses.value
    : allClasses.value.filter((c) => c.homeroomTeacherId === auth.user?.id),
)
const classNameById = (id: string) => allClasses.value.find((c) => c.id === id)?.name ?? id
const freeClassOptions = computed(() =>
  allowedClasses.value
    .filter((c) => !classIds.value.includes(c.id))
    .map((c) => ({ value: c.id, label: c.name })),
)
const noOwnClasses = computed(
  () => !fullScope.value && classesLoaded.value && allowedClasses.value.length === 0,
)

async function loadClasses() {
  try {
    allClasses.value = (await classesApi.list({ limit: 100 })).items.filter((c) => !c.isArchived)
  } catch {
    allClasses.value = []
  } finally {
    classesLoaded.value = true
    // Sinf rahbarida bitta sinf bo'lsa, oldindan tanlanadi
    if (
      !fullScope.value &&
      audienceType.value === 'classes' &&
      allowedClasses.value.length === 1 &&
      classIds.value.length === 0
    ) {
      classIds.value = [allowedClasses.value[0]!.id]
    }
  }
}

function addClass(id: string) {
  if (id && !classIds.value.includes(id)) classIds.value = [...classIds.value, id]
}
function removeClass(id: string) {
  classIds.value = classIds.value.filter((c) => c !== id)
}

// --- o'quvchilar ---
const studentClassId = ref('')
const studentQuery = ref('')
const studentResults = ref<Student[]>([])
const studentsLoading = ref(false)
let studentTimer: ReturnType<typeof setTimeout> | null = null
let studentSeq = 0

const studentClassOptions = computed(() => [
  ...(fullScope.value ? [{ value: '', label: t('common.all') }] : []),
  ...allowedClasses.value.map((c) => ({ value: c.id, label: c.name })),
])

async function searchStudents() {
  const q = studentQuery.value.trim()
  const classId = studentClassId.value || undefined
  if (!classId && q.length < 2) {
    studentResults.value = []
    return
  }
  const current = ++studentSeq
  studentsLoading.value = true
  try {
    const res = await studentsApi.list({ search: q || undefined, classId, limit: 20 })
    if (current !== studentSeq) return
    const allowed = new Set(allowedClasses.value.map((c) => c.id))
    studentResults.value = fullScope.value
      ? res.items
      : res.items.filter((s) => allowed.has(s.classId))
  } catch {
    if (current === studentSeq) studentResults.value = []
  } finally {
    if (current === studentSeq) studentsLoading.value = false
  }
}
watch([studentQuery, studentClassId], () => {
  if (studentTimer) clearTimeout(studentTimer)
  studentTimer = setTimeout(() => void searchStudents(), 300)
})
function addStudent(s: Student) {
  if (pickedStudents.value.some((p) => p.id === s.id)) return
  pickedStudents.value = [
    ...pickedStudents.value,
    { id: s.id, name: s.fullName, className: s.class?.name ?? '' },
  ]
}
function removeStudent(id: string) {
  pickedStudents.value = pickedStudents.value.filter((s) => s.id !== id)
}

// --- yuboriladigan qiymat ---
const audiencePayload = computed<AnnouncementAudiencePayload | null>(() => {
  if (audienceType.value === 'school') return fullScope.value ? { type: 'school' } : null
  if (audienceType.value === 'classes') {
    return classIds.value.length ? { type: 'classes', classIds: classIds.value } : null
  }
  return pickedStudents.value.length
    ? { type: 'students', studentIds: pickedStudents.value.map((s) => s.id) }
    : null
})

function buildPayload(audience: AnnouncementAudiencePayload): AnnouncementPayload {
  return {
    title: title.value.trim(),
    body: body.value.trim(),
    importance: importance.value,
    expiresAt: expiresAtFromDate(expiresDate.value),
    audience,
    ...(images.value.length ? { imageIds: images.value.map((i) => i.id) } : {}),
  }
}

// --- oluvchilar soni (preview=true), debounce ---
type PreviewState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ready'; data: AnnouncementPreview }
  | { kind: 'error' }
const preview = ref<PreviewState>({ kind: 'idle' })
let previewTimer: ReturnType<typeof setTimeout> | null = null
let previewSeq = 0

async function runPreview() {
  const audience = audiencePayload.value
  if (!audience) {
    preview.value = { kind: 'idle' }
    return
  }
  const current = ++previewSeq
  preview.value = { kind: 'loading' }
  try {
    // Matn/sarlavha preview ga ta'sir qilmaydi, lekin backend ularni talab qiladi: bo'sh bo'lsa vaqtinchalik qiymat
    const data = await parentAnnouncementsApi.preview({
      ...buildPayload(audience),
      title: title.value.trim() || '-',
      body: body.value.trim() || '-',
      expiresAt: null,
      imageIds: undefined,
    })
    if (current === previewSeq) preview.value = { kind: 'ready', data }
  } catch {
    if (current === previewSeq) preview.value = { kind: 'error' }
  }
}

function schedulePreview() {
  if (previewTimer) clearTimeout(previewTimer)
  previewSeq++
  if (!audiencePayload.value) {
    preview.value = { kind: 'idle' }
    return
  }
  preview.value = { kind: 'loading' }
  previewTimer = setTimeout(() => void runPreview(), props.previewDelayMs)
}
watch([audiencePayload, importance], schedulePreview, { deep: true })

const recipients = computed(() => (preview.value.kind === 'ready' ? preview.value.data : null))

// --- ochilganda boshlang'ich holat ---
function reset() {
  audienceType.value = fullScope.value ? 'school' : 'classes'
  classIds.value = []
  pickedStudents.value = []
  studentClassId.value = ''
  studentQuery.value = ''
  studentResults.value = []
  title.value = ''
  body.value = ''
  importance.value = 'normal'
  expiresDate.value = ''
  errors.value = {}
  submitError.value = ''
  preview.value = { kind: 'idle' }
  images.value = []
  imageState.value = { busy: false, hasError: false }
  picker.value?.reset()
}
watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return
    reset()
    void loadClasses()
    if (audiencePayload.value) schedulePreview()
  },
  { immediate: true },
)
watch(audienceType, () => {
  errors.value = { ...errors.value, audience: '' }
})
onBeforeUnmount(() => {
  if (previewTimer) clearTimeout(previewTimer)
  if (studentTimer) clearTimeout(studentTimer)
})

// --- Telegram ko'rinishi ---
/** Maktab nomi preview javobidan (sinf rahbari /schools/:id ni o'qiy olmaydi); kelguncha ilova nomi */
const lastSchoolName = ref('')
watch(preview, (p) => {
  if (p.kind === 'ready' && p.data.schoolName) lastSchoolName.value = p.data.schoolName
})
const schoolName = computed(() => lastSchoolName.value || branding.appName)
const tgHead = computed(
  () =>
    `📢 ${importance.value === 'important' ? t('parents.announcements.compose.tgHeadImportant') : t('parents.announcements.compose.tgHeadNormal')} · ${schoolName.value}`,
)
const tgBody = computed(() => {
  const s = body.value.trim()
  return s.length > 160 ? `${s.slice(0, 160)}...` : s
})
const tgValid = computed(() => {
  if (!expiresDate.value) return ''
  const [y, m, d] = expiresDate.value.split('-')
  return `${t('parents.announcements.compose.tgValidUntil')}: ${d}.${m}.${y} 23:59`
})

const todayIso = computed(() => {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
})

// --- yuborish ---
function validate(): AnnouncementAudiencePayload | null {
  const e: Record<string, string> = {}
  if (!title.value.trim()) e.title = t('parents.announcements.compose.titleRequired')
  if (!body.value.trim()) e.body = t('parents.announcements.compose.bodyRequired')
  if (!audiencePayload.value) e.audience = t('parents.announcements.compose.audienceRequired')
  if (expiresDate.value && expiresDate.value < todayIso.value) {
    e.expiresAt = t('parents.announcements.compose.expiresPast')
  }
  errors.value = e
  return Object.keys(e).length ? null : audiencePayload.value
}

const canSubmit = computed(
  () =>
    !submitting.value &&
    !noOwnClasses.value &&
    !imageState.value.busy &&
    !imageState.value.hasError &&
    recipients.value !== null &&
    recipients.value.recipients > 0,
)

async function submit() {
  if (submitting.value) return
  submitError.value = ''
  const audience = validate()
  if (!audience || !recipients.value) return
  const ok = await confirm({
    title: t('parents.announcements.compose.confirmTitle', { n: recipients.value.recipients }),
    message: t('parents.announcements.compose.confirmText'),
    confirmText: t('parents.announcements.compose.confirmSend'),
  })
  if (!ok) return
  submitting.value = true
  try {
    await parentAnnouncementsApi.create(buildPayload(audience))
    toast.success(t('parents.announcements.compose.sentToast'))
    // Rasmlar e'longa bog'landi: serverdagi nusxalar o'chirilmaydi
    picker.value?.reset()
    emit('created')
  } catch (err) {
    const e = toApiError(err)
    // 429 (kunlik limit) va 400 (sabab): serverning aniq xabari
    submitError.value =
      e.code === 'RATE_LIMITED' && e.message && !/^Request failed/.test(e.message)
        ? e.message
        : detailedErrorMessage(e, t)
  } finally {
    submitting.value = false
  }
}

/** Bekor qilish / yopish: yuklangan, lekin yuborilmagan rasmlar best-effort o'chiriladi */
function requestClose() {
  void picker.value?.discard()
  emit('close')
}

const inputClass =
  'block w-full rounded-lg border bg-surface px-3 py-2 text-sm text-fg focus:border-primary-500'
const segBtn =
  'flex-1 px-3 py-2 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500'
</script>

<template>
  <BaseModal
    :open="open"
    :title="t('parents.announcements.compose.title')"
    size="lg"
    persistent
    @close="requestClose"
  >
    <form class="space-y-4" novalidate data-testid="announce-form" @submit.prevent="submit">
      <!-- Kimga -->
      <div>
        <div id="announce-to-label" class="mb-1.5 text-sm font-medium text-fg">
          {{ t('parents.announcements.compose.to') }}
        </div>
        <div
          class="flex overflow-hidden rounded-lg border border-border"
          role="radiogroup"
          aria-labelledby="announce-to-label"
        >
          <button
            v-for="a in audienceTypes"
            :key="a"
            type="button"
            role="radio"
            :aria-checked="audienceType === a"
            :class="[
              segBtn,
              audienceType === a
                ? 'bg-primary-100 text-primary-700'
                : 'text-fg-muted hover:bg-surface-muted',
            ]"
            :data-testid="`audience-${a}`"
            @click="audienceType = a"
          >
            {{ t(`parents.announcements.audienceType.${a}`) }}
          </button>
        </div>

        <div v-if="audienceType === 'classes'" class="mt-3" data-testid="audience-classes-box">
          <ul v-if="classIds.length" class="mb-2 flex flex-wrap gap-1.5">
            <li v-for="id in classIds" :key="id">
              <span
                class="inline-flex items-center gap-1 rounded-full bg-primary-100 px-2.5 py-0.5 text-xs font-medium text-primary-700"
              >
                {{ classNameById(id) }}
                <button
                  type="button"
                  class="rounded-full hover:text-danger"
                  :aria-label="
                    t('parents.announcements.compose.removeItem', { name: classNameById(id) })
                  "
                  @click="removeClass(id)"
                >
                  <X class="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </span>
            </li>
          </ul>
          <BaseSelect
            v-if="freeClassOptions.length"
            model-value=""
            :label="t('parents.announcements.compose.addClass')"
            :placeholder="t('parents.announcements.compose.classPlaceholder')"
            :options="freeClassOptions"
            data-testid="add-class"
            @update:model-value="addClass"
          />
          <p v-if="!fullScope" class="mt-1 text-xs text-fg-muted">
            {{ t('parents.announcements.compose.classHintTeacher') }}
          </p>
          <p
            v-if="noOwnClasses"
            class="mt-1 text-sm text-danger"
            role="alert"
            data-testid="no-own-classes"
          >
            {{ t('parents.announcements.compose.noOwnClasses') }}
          </p>
        </div>

        <div
          v-if="audienceType === 'students'"
          class="mt-3 space-y-2"
          data-testid="audience-students-box"
        >
          <ul v-if="pickedStudents.length" class="flex flex-wrap gap-1.5">
            <li v-for="s in pickedStudents" :key="s.id">
              <span
                class="inline-flex items-center gap-1 rounded-full bg-primary-100 px-2.5 py-0.5 text-xs font-medium text-primary-700"
              >
                {{ s.name }}<template v-if="s.className"> ({{ s.className }})</template>
                <button
                  type="button"
                  class="rounded-full hover:text-danger"
                  :aria-label="t('parents.announcements.compose.removeItem', { name: s.name })"
                  @click="removeStudent(s.id)"
                >
                  <X class="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </span>
            </li>
          </ul>
          <div class="grid gap-2 sm:grid-cols-[10rem_1fr]">
            <BaseSelect
              v-model="studentClassId"
              :label="t('parents.announcements.compose.studentClass')"
              :options="studentClassOptions"
            />
            <BaseInput
              v-model="studentQuery"
              :label="t('parents.announcements.compose.students')"
              :placeholder="t('parents.announcements.compose.studentSearch')"
              data-testid="student-search"
            />
          </div>
          <p v-if="!studentClassId && studentQuery.trim().length < 2" class="text-xs text-fg-muted">
            {{ t('parents.announcements.compose.studentSearchHint') }}
          </p>
          <ul
            v-else-if="studentResults.length"
            class="max-h-40 divide-y divide-border overflow-y-auto rounded-lg border border-border"
            data-testid="student-results"
          >
            <li v-for="s in studentResults" :key="s.id">
              <button
                type="button"
                class="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-surface-muted"
                :disabled="pickedStudents.some((p) => p.id === s.id)"
                @click="addStudent(s)"
              >
                <span class="text-fg">{{ s.fullName }}</span>
                <span class="text-xs text-fg-muted">{{ s.class?.name }}</span>
              </button>
            </li>
          </ul>
          <p v-else-if="!studentsLoading" class="text-xs text-fg-muted">
            {{ t('parents.announcements.compose.studentNone') }}
          </p>
        </div>
        <p v-if="errors.audience" class="mt-1 text-xs text-danger" role="alert">
          {{ errors.audience }}
        </p>
      </div>

      <!-- Sarlavha -->
      <BaseInput
        v-model="title"
        :label="t('parents.announcements.compose.subject')"
        :maxlength="ANNOUNCE_TITLE_MAX"
        :error="errors.title"
        :hint="`${title.length} / ${ANNOUNCE_TITLE_MAX}`"
        data-testid="announce-title-input"
      />

      <!-- Matn -->
      <div>
        <label for="announce-body" class="mb-1.5 block text-sm font-medium text-fg">
          {{ t('parents.announcements.compose.body') }}
        </label>
        <textarea
          id="announce-body"
          v-model="body"
          rows="6"
          :maxlength="ANNOUNCE_BODY_MAX"
          :class="[inputClass, errors.body ? 'border-danger' : 'border-border', 'resize-y']"
          :aria-invalid="!!errors.body"
          data-testid="announce-body-input"
        />
        <div class="mt-1 flex justify-between gap-2 text-xs">
          <p v-if="errors.body" class="text-danger" role="alert">{{ errors.body }}</p>
          <span v-else />
          <span class="text-fg-muted" data-testid="body-counter">
            {{
              t('parents.announcements.compose.counter', { n: body.length, max: ANNOUNCE_BODY_MAX })
            }}
            · {{ t('parents.announcements.compose.noTranslate') }}
          </span>
        </div>
      </div>

      <!-- Rasmlar -->
      <AnnouncementImagePicker ref="picker" v-model="images" @state="imageState = $event" />

      <!-- Muhimlik va muddat -->
      <div class="grid gap-3 sm:grid-cols-2">
        <div>
          <div id="announce-imp-label" class="mb-1.5 text-sm font-medium text-fg">
            {{ t('parents.announcements.compose.importance') }}
          </div>
          <div
            class="flex overflow-hidden rounded-lg border border-border"
            role="radiogroup"
            aria-labelledby="announce-imp-label"
          >
            <button
              v-for="i in ['normal', 'important'] as const"
              :key="i"
              type="button"
              role="radio"
              :aria-checked="importance === i"
              :class="[
                segBtn,
                importance === i
                  ? i === 'important'
                    ? 'bg-danger-soft text-danger'
                    : 'bg-primary-100 text-primary-700'
                  : 'text-fg-muted hover:bg-surface-muted',
              ]"
              :data-testid="`importance-${i}`"
              @click="importance = i"
            >
              {{ t(`parents.announcements.importance.${i}`) }}
            </button>
          </div>
        </div>
        <BaseInput
          v-model="expiresDate"
          type="date"
          :min="todayIso"
          :label="t('parents.announcements.compose.expires')"
          :error="errors.expiresAt"
          :hint="t('parents.announcements.compose.expiresHint')"
          data-testid="announce-expires"
        />
      </div>
      <p class="text-xs text-fg-muted" data-testid="importance-hint">
        {{
          importance === 'important'
            ? t('parents.announcements.compose.importantHint')
            : t('parents.announcements.compose.normalHint')
        }}
      </p>

      <!-- Telegram ko'rinishi -->
      <div
        class="rounded-lg border border-dashed border-border bg-surface-muted p-3 text-xs"
        data-testid="tg-preview"
      >
        <div class="mb-1 font-medium text-fg-muted">
          {{ t('parents.announcements.compose.tgPreview') }}
        </div>
        <p class="font-semibold text-fg">{{ tgHead }}</p>
        <p class="mt-1 font-semibold text-fg">{{ title.trim() }}</p>
        <p class="whitespace-pre-line text-fg">
          {{ tgBody || t('parents.announcements.compose.tgEmptyBody') }}
        </p>
        <p v-if="tgValid" class="mt-1 text-fg-muted">{{ tgValid }}</p>
        <div
          v-if="images.length"
          class="mt-2 flex items-center gap-2 border-t border-border pt-2"
          data-testid="tg-images"
        >
          <div class="grid w-24 shrink-0 grid-cols-2 gap-0.5" aria-hidden="true">
            <img
              v-for="(img, i) in images.slice(0, 3)"
              :key="img.id"
              :src="img.previewUrl"
              alt=""
              class="h-8 w-full rounded object-cover"
              :class="i === 0 ? 'col-span-2 h-12' : ''"
            />
          </div>
          <p class="text-fg-muted">
            {{
              images.length === 1
                ? t('parents.announcements.compose.images.tgPhoto')
                : t('parents.announcements.compose.images.tgAlbum', { n: images.length })
            }}
          </p>
        </div>
      </div>

      <!-- Oluvchilar soni -->
      <div
        class="rounded-lg bg-surface-muted p-3 text-sm"
        aria-live="polite"
        data-testid="recipients-box"
      >
        <template v-if="preview.kind === 'ready'">
          <p
            v-if="preview.data.recipients > 0"
            class="font-semibold text-fg"
            data-testid="recipients-count"
          >
            {{ t('parents.announcements.compose.recipients', { n: preview.data.recipients }) }}
          </p>
          <p v-else class="text-danger" data-testid="recipients-none">
            {{ t('parents.announcements.compose.recipientsNone') }}
          </p>
          <p
            v-if="preview.data.recipients > 0"
            class="text-xs text-fg-muted"
            data-testid="recipients-split"
          >
            {{
              t('parents.announcements.compose.recipientsSplit', {
                tg: preview.data.withTelegram,
                app: preview.data.withoutTelegram,
              })
            }}
          </p>
          <p
            v-if="preview.data.recipients > 0 && images.length"
            class="text-xs text-fg-muted"
            data-testid="recipients-images"
          >
            {{
              t('parents.announcements.compose.images.summary', {
                n: images.length,
                size: formatBytes(imagesSize),
              })
            }}
          </p>
        </template>
        <p v-else-if="preview.kind === 'loading'" class="text-fg-muted">
          {{ t('parents.announcements.compose.recipientsLoading') }}
        </p>
        <p v-else-if="preview.kind === 'error'" class="text-danger" role="alert">
          {{ t('parents.announcements.compose.recipientsFailed') }}
          <button type="button" class="ml-1 underline" @click="runPreview()">
            {{ t('common.retry') }}
          </button>
        </p>
        <p v-else class="text-fg-muted">{{ t('parents.announcements.compose.recipientsIdle') }}</p>
      </div>

      <p
        v-if="submitError"
        class="whitespace-pre-line rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger"
        role="alert"
        data-testid="submit-error"
      >
        <strong class="block">{{ t('parents.announcements.compose.errorTitle') }}</strong>
        {{ submitError }}
      </p>
      <p
        v-if="imageState.busy || imageState.hasError"
        class="text-right text-xs text-fg-muted"
        data-testid="images-block-hint"
      >
        {{ t('parents.announcements.compose.images.blockHint') }}
      </p>
    </form>
    <template #footer>
      <BaseButton variant="secondary" data-testid="announce-cancel" @click="requestClose">
        {{ t('parents.announcements.compose.cancel') }}
      </BaseButton>
      <BaseButton
        :disabled="!canSubmit"
        :loading="submitting"
        data-testid="announce-submit"
        @click="submit"
      >
        {{ t('parents.announcements.compose.submit') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
