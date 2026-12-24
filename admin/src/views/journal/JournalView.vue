<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { AlertCircle, NotebookText, Plus } from 'lucide-vue-next'
import {
  journalApi,
  type JournalGridData,
  type JournalOptions,
  type JournalQuery,
} from '@/api/journal.api'
import type { ExportFormat } from '@/api/types'
import HomeworkFormModal, { type HomeworkPreset } from '@/components/homework/HomeworkFormModal.vue'
import NeedsSchool from '@/components/domain/NeedsSchool.vue'
import JournalDayList from '@/components/journal/JournalDayList.vue'
import JournalFilters from '@/components/journal/JournalFilters.vue'
import JournalGrid from '@/components/journal/JournalGrid.vue'
import JournalLegend from '@/components/journal/JournalLegend.vue'
import {
  isDate,
  monthRange,
  rangeError,
  subjectPairOptions,
} from '@/components/journal/journal.utils'
import BaseButton from '@/components/ui/BaseButton.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { useNeedsSchool } from '@/composables/useNeedsSchool'
import { useToast } from '@/composables/useToast'
import { PERMISSIONS } from '@/constants/permissions'
import { useAuthStore } from '@/stores/auth'
import { useHomeworkFlagStore } from '@/stores/homeworkFlag'
import { useSchoolContextStore } from '@/stores/school-context'
import { errorMessage, exportErrorMessage } from '@/utils/errors'
import { formatDate } from '@/utils/format'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const needsSchool = useNeedsSchool()
const auth = useAuthStore()
const homeworkFlag = useHomeworkFlagStore()
const schoolCtx = useSchoolContextStore()

// ---------- Moslashuvchan rejim: < md (768px) da "kun bo'yicha" ro'yxat ----------
const mobile = ref(false)
let mql: MediaQueryList | null = null
const onMql = (e: MediaQueryListEvent) => (mobile.value = e.matches)
onMounted(() => {
  if (typeof window.matchMedia !== 'function') return
  mql = window.matchMedia('(max-width: 767px)')
  mobile.value = mql.matches
  mql.addEventListener?.('change', onMql)
})
onBeforeUnmount(() => mql?.removeEventListener?.('change', onMql))

// ---------- Filtrlar ----------
const options = ref<JournalOptions | null>(null)
const optionsLoading = ref(false)
const optionsError = ref('')
const classId = ref('')
const subjectId = ref('')
/** Fanning bir nechta o'qituvchisi bo'lsa: jurnal (fan, o'qituvchi) juftligi bo'yicha */
const teacherId = ref('')
const from = ref('')
const to = ref('')

const today = computed(() => options.value?.today ?? '')
const periodError = computed(() =>
  from.value && to.value ? rangeError(from.value, to.value) : null,
)
const validDates = computed(() => isDate(from.value) && isDate(to.value))
const query = computed<JournalQuery | null>(() =>
  classId.value && subjectId.value && validDates.value && !periodError.value
    ? {
        classId: classId.value,
        subjectId: subjectId.value,
        ...(teacherId.value ? { teacherId: teacherId.value } : {}),
        from: from.value,
        to: to.value,
      }
    : null,
)

function subjectsOf(cid: string) {
  return options.value?.classes.find((c) => c.id === cid)?.subjects ?? []
}

function applyQuery() {
  const o = options.value
  if (!o) return
  const q = route.query
  const qc = typeof q.classId === 'string' ? q.classId : ''
  classId.value = o.classes.some((c) => c.id === qc) ? qc : ''
  const qs = typeof q.subjectId === 'string' ? q.subjectId : ''
  const qt = typeof q.teacherId === 'string' ? q.teacherId : ''
  const picked = classId.value ? subjectsOf(classId.value).find((s) => s.id === qs) : undefined
  // Bir nechta o'qituvchili fan faqat juftlik (o'qituvchi) bilan tanlanadi
  const multi = (picked?.teachers?.length ?? 0) > 1
  const pairOk = !multi || (!!qt && !!picked?.teachers?.some((x) => x.id === qt))
  subjectId.value = picked && pairOk ? qs : ''
  teacherId.value = picked && pairOk && multi ? qt : ''
  if (isDate(q.from) && isDate(q.to)) {
    from.value = q.from
    to.value = q.to
  } else {
    const r = monthRange(o.today, 0)
    from.value = r.from
    to.value = r.to
  }
}

async function loadOptions() {
  optionsLoading.value = true
  optionsError.value = ''
  try {
    options.value = await journalApi.options()
    applyQuery()
  } catch (e) {
    optionsError.value = errorMessage(e, t)
  } finally {
    optionsLoading.value = false
  }
}

function onClass(id: string) {
  classId.value = id
  const subs = subjectsOf(id)
  const stillValid = subs.some(
    (s) =>
      s.id === subjectId.value &&
      (teacherId.value ? !!s.teachers?.some((x) => x.id === teacherId.value) : true),
  )
  if (!stillValid) {
    // O'qituvchining sinfida bitta variant (fan yoki fan-o'qituvchi juftligi) bo'lsa, uni darrov tanlaymiz
    const opts = subjectPairOptions(subs)
    const only = opts.length === 1 ? opts[0]!.value.split(':') : null
    subjectId.value = only?.[0] ?? ''
    teacherId.value = only?.[1] ?? ''
  }
}
function onRange(f: string, tt: string) {
  from.value = f
  to.value = tt
}

// URL bilan sinxronlash (ulashiladigan havola)
watch([classId, subjectId, teacherId, from, to], () => {
  if (!options.value) return
  const next: Record<string, string> = {}
  if (classId.value) next.classId = classId.value
  if (subjectId.value) next.subjectId = subjectId.value
  if (teacherId.value) next.teacherId = teacherId.value
  if (isDate(from.value)) next.from = from.value
  if (isDate(to.value)) next.to = to.value
  void router.replace({ query: next })
})

// ---------- Uy vazifasi (dars kartasi): faqat o'qituvchi, o'ziga biriktirilgan fan ----------
const homeworkPreset = computed<HomeworkPreset | null>(() => {
  if (!homeworkFlag.enabled || auth.user?.role !== 'teacher') return null
  if (!auth.hasPermission(PERMISSIONS.HOMEWORK_CREATE)) return null
  const cls = options.value?.classes.find((c) => c.id === classId.value)
  const subject = cls?.subjects.find((s) => s.id === subjectId.value)
  if (!cls || !subject?.assigned) return null
  return {
    classId: cls.id,
    className: cls.name,
    subjectId: subject.id,
    subjectName: subject.name,
  }
})
const homeworkOpen = ref(false)
const homeworkDay = computed(() => {
  if (!today.value) return ''
  const wd = new Date(`${today.value}T00:00:00Z`).getUTCDay() || 7
  return `${t(`journal.weekdayLong.${wd}`)}, ${formatDate(today.value)}`
})

// ---------- Ma'lumot ----------
const data = ref<JournalGridData | null>(null)
const loading = ref(false)
const error = ref('')
let seq = 0

async function load() {
  const q = query.value
  const id = ++seq
  if (!q) {
    data.value = null
    loading.value = false
    error.value = ''
    return
  }
  loading.value = true
  error.value = ''
  try {
    const res = await journalApi.subject(q)
    if (id !== seq) return
    data.value = res
  } catch (e) {
    if (id !== seq) return
    data.value = null
    error.value = errorMessage(e, t)
  } finally {
    if (id === seq) loading.value = false
  }
}
watch(query, () => void load(), { deep: true })

// ---------- Eksport ----------
const busy = ref<ExportFormat | null>(null)
async function doExport(format: ExportFormat) {
  const q = query.value
  if (!q || busy.value) return
  busy.value = format
  try {
    const name = await journalApi.export(format, q)
    toast.success(t('journal.downloaded', { name }))
  } catch (e) {
    toast.error(exportErrorMessage(e, t))
  } finally {
    busy.value = null
  }
}

onMounted(() => {
  if (!needsSchool.value) void loadOptions()
})
watch(
  () => [needsSchool.value, schoolCtx.schoolId] as const,
  () => {
    seq++
    options.value = null
    data.value = null
    classId.value = ''
    subjectId.value = ''
    teacherId.value = ''
    if (!needsSchool.value) void loadOptions()
  },
)
</script>

<template>
  <!-- Ixcham sarlavha: nom va tanlangan sinf/fan/o'qituvchi bitta qatorda -->
  <header class="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
    <h1 class="text-lg font-semibold text-fg sm:text-xl">{{ t('journal.title') }}</h1>
    <p
      v-if="data && !loading && !error"
      class="min-w-0 truncate text-sm text-fg-muted"
      data-testid="journal-info"
    >
      <b class="text-fg">{{ data.class.name }}</b> · {{ data.subject.name }}
      <template v-if="data.teacher">
        · {{ t('journal.teacher') }}: {{ data.teacher.fullName }}</template
      >
    </p>
  </header>

  <NeedsSchool v-if="needsSchool" />
  <template v-else>
    <div v-if="optionsLoading && !options" class="space-y-3" data-testid="options-loading">
      <Skeleton class="h-28 w-full" />
    </div>
    <div v-else-if="optionsError" class="card" data-testid="options-error">
      <EmptyState :icon="AlertCircle" :title="t('journal.error.title')" :description="optionsError">
        <BaseButton variant="secondary" @click="loadOptions">{{ t('common.retry') }}</BaseButton>
      </EmptyState>
    </div>
    <template v-else-if="options">
      <JournalFilters
        :options="options"
        :class-id="classId"
        :subject-id="subjectId"
        :teacher-id="teacherId"
        :from="from"
        :to="to"
        :error="periodError"
        :can-export="true"
        :busy="busy"
        @update:class-id="onClass"
        @update:subject-id="subjectId = $event"
        @update:teacher-id="teacherId = $event"
        @range="onRange"
        @export="doExport"
      />

      <div
        v-if="homeworkPreset"
        class="card mb-3 flex flex-wrap items-center justify-between gap-2 p-3"
        data-testid="journal-homework"
      >
        <div class="min-w-0">
          <p class="truncate text-sm font-semibold text-fg">
            {{ homeworkPreset.className }} · {{ homeworkPreset.subjectName }}
          </p>
          <p class="text-xs text-fg-muted">{{ homeworkDay }}</p>
        </div>
        <BaseButton
          variant="secondary"
          size="sm"
          data-testid="journal-homework-add"
          @click="homeworkOpen = true"
        >
          <Plus class="h-4 w-4" aria-hidden="true" /> {{ t('homework.add') }}
        </BaseButton>
        <HomeworkFormModal
          :open="homeworkOpen"
          :preset="homeworkPreset"
          @close="homeworkOpen = false"
          @saved="homeworkOpen = false"
        />
      </div>

      <div v-if="!options.classes.length" class="card">
        <EmptyState
          :icon="NotebookText"
          :title="t('journal.empty.noClasses')"
          :description="t('journal.empty.noClassesText')"
        />
      </div>
      <div v-else-if="!classId || !subjectId" class="card" data-testid="empty-select">
        <EmptyState
          :icon="NotebookText"
          :title="t('journal.empty.selectTitle')"
          :description="t('journal.empty.selectText')"
        />
      </div>
      <div v-else-if="!query" class="card" data-testid="empty-range">
        <EmptyState :icon="NotebookText" :title="t('journal.empty.rangeTitle')" />
      </div>
      <div v-else-if="loading" class="space-y-2" data-testid="grid-loading">
        <Skeleton v-for="i in 8" :key="i" class="h-9 w-full" />
      </div>
      <div v-else-if="error" class="card" data-testid="grid-error">
        <EmptyState :icon="AlertCircle" :title="t('journal.error.title')" :description="error">
          <BaseButton variant="secondary" @click="load">{{ t('common.retry') }}</BaseButton>
        </EmptyState>
      </div>
      <template v-else-if="data">
        <div v-if="!data.students.length" class="card" data-testid="empty-students">
          <EmptyState :icon="NotebookText" :title="t('journal.empty.noStudents')" />
        </div>
        <div v-else-if="!data.columns.length" class="card" data-testid="empty-days">
          <EmptyState :icon="NotebookText" :title="t('journal.empty.noDays')" />
        </div>
        <template v-else>
          <JournalDayList v-if="mobile" :data="data" :today="today" />
          <JournalGrid v-else :data="data" :today="today" />
          <div class="mt-3"><JournalLegend /></div>
        </template>
      </template>
    </template>
  </template>
</template>
