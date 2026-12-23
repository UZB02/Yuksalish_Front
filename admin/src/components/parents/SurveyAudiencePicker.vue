<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { X } from 'lucide-vue-next'
import { classesApi } from '@/api/classes.api'
import { studentsApi } from '@/api/students.api'
import type {
  AnnouncementAudiencePayload,
  AnnouncementAudienceType,
  SchoolClass,
  Student,
} from '@/api/types'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import { useAuthStore } from '@/stores/auth'

/**
 * "Kimga" tanlovi (so'rovnoma modali; e'lon/tadbir `AudiencePicker.vue` ni ishlatadi — keyin birlashtirish mumkin). Har yangi oynada qayta yaratiladi;
 * tanlangan qiymat `update:modelValue` orqali (to'liq bo'lmasa null).
 */
const props = defineProps<{
  /** Butun maktab va istalgan sinf; aks holda faqat o'z sinfi (sinf rahbari) */
  fullScope: boolean
  error?: string
  disabled?: boolean
  /** Tahrirlashda boshlang'ich qiymat */
  initial?: {
    type: AnnouncementAudienceType
    classIds: string[]
    studentIds: string[]
  }
}>()
const emit = defineEmits<{
  'update:modelValue': [value: AnnouncementAudiencePayload | null]
  'update:noOwnClasses': [value: boolean]
}>()

const { t } = useI18n()
const auth = useAuthStore()

const fullScope = computed(() => props.fullScope)
const audienceTypes = computed<AnnouncementAudienceType[]>(() =>
  fullScope.value ? ['school', 'classes', 'students'] : ['classes', 'students'],
)
const audienceType = ref<AnnouncementAudienceType>(
  props.initial?.type ?? (props.fullScope ? 'school' : 'classes'),
)
const classIds = ref<string[]>([...(props.initial?.classIds ?? [])])
const pickedStudents = ref<{ id: string; name: string; className: string }[]>(
  (props.initial?.studentIds ?? []).map((id) => ({ id, name: '...', className: '' })),
)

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

// --- tanlangan qiymat ---
const audiencePayload = computed<AnnouncementAudiencePayload | null>(() => {
  if (audienceType.value === 'school') return fullScope.value ? { type: 'school' } : null
  if (audienceType.value === 'classes') {
    return classIds.value.length ? { type: 'classes', classIds: classIds.value } : null
  }
  return pickedStudents.value.length
    ? { type: 'students', studentIds: pickedStudents.value.map((s) => s.id) }
    : null
})

watch(audiencePayload, (v) => emit('update:modelValue', v), { immediate: true })
watch(noOwnClasses, (v) => emit('update:noOwnClasses', v), { immediate: true })

/** Tahrirlashda o'quvchi ismlari (DTO da faqat id) */
async function loadPickedNames() {
  const found = await Promise.all(
    (props.initial?.studentIds ?? []).map((id) => studentsApi.get(id).catch(() => null)),
  )
  const byId = new Map(found.flatMap((s) => (s ? [[s.id, s] as const] : [])))
  pickedStudents.value = pickedStudents.value.map((p) => {
    const s = byId.get(p.id)
    return s ? { id: s.id, name: s.fullName, className: s.class?.name ?? '' } : p
  })
}

onMounted(() => {
  void loadClasses()
  if (props.initial?.studentIds.length) void loadPickedNames()
})
onBeforeUnmount(() => {
  if (studentTimer) clearTimeout(studentTimer)
})

const segBtn =
  'flex-1 px-3 py-2 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500'
</script>

<template>
  <fieldset class="min-w-0" :disabled="disabled">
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
    <p v-if="error" class="mt-1 text-xs text-danger" role="alert">
      {{ error }}
    </p>
  </fieldset>
</template>
