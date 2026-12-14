<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  teacherActivityApi,
  type CalendarEntry,
  type CalendarKind,
  type CalendarScope,
} from '@/api/teacherActivity.api'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import { useToast } from '@/composables/useToast'
import { activityErrorMessage } from '@/utils/teacherActivity'

const CALENDAR_KINDS: readonly CalendarKind[] = ['holiday', 'vacation', 'exam_week', 'other']

const props = defineProps<{
  open: boolean
  entry?: CalendarEntry | null
  /** Umumiy (global) yozuv yuritish mumkinmi (superadmin) */
  canGlobal: boolean
  /** Maktab yozuvi yaratish mumkinmi (maktab tanlangan) */
  canSchool: boolean
  defaultDate: string
}>()
const emit = defineEmits<{ close: []; saved: [] }>()

const { t } = useI18n()
const toast = useToast()

const scope = ref<CalendarScope>('school')
const kind = ref<CalendarKind>('holiday')
const title = ref('')
const from = ref('')
const to = ref('')
const submitting = ref(false)
const submitted = ref(false)
const serverError = ref('')
const isEdit = computed(() => !!props.entry)

watch(
  () => props.open,
  (o) => {
    if (!o) return
    submitted.value = false
    serverError.value = ''
    scope.value = props.entry?.scope ?? (props.canSchool ? 'school' : 'global')
    kind.value = props.entry?.kind ?? 'holiday'
    title.value = props.entry?.title ?? ''
    from.value = props.entry?.from ?? props.defaultDate
    to.value = props.entry?.to ?? props.defaultDate
  },
  { immediate: true },
)

const scopeOptions = computed(() => [
  ...(props.canSchool
    ? [{ value: 'school', label: t('teacherActivity.calendar.scope.school') }]
    : []),
  ...(props.canGlobal
    ? [{ value: 'global', label: t('teacherActivity.calendar.scope.global') }]
    : []),
])
const kindOptions = computed(() =>
  CALENDAR_KINDS.map((k) => ({ value: k, label: t(`teacherActivity.calendar.kind.${k}`) })),
)

const errors = computed(() => {
  const e: { title?: string; from?: string; to?: string } = {}
  if (!title.value.trim()) e.title = t('validation.required')
  else if (title.value.trim().length > 120)
    e.title = t('teacherActivity.form.titleTooLong', { n: 120 })
  if (!from.value) e.from = t('validation.required')
  if (!to.value) e.to = t('validation.required')
  if (from.value && to.value && from.value > to.value) e.to = t('teacherActivity.form.orderError')
  return e
})

async function submit() {
  submitted.value = true
  serverError.value = ''
  if (Object.keys(errors.value).length) return
  submitting.value = true
  try {
    const body = {
      from: from.value,
      to: to.value,
      kind: kind.value,
      title: title.value.trim(),
    }
    if (props.entry) await teacherActivityApi.updateCalendar(props.entry.id, body)
    else await teacherActivityApi.createCalendar({ scope: scope.value, ...body })
    toast.success(
      t(isEdit.value ? 'teacherActivity.calendar.updated' : 'teacherActivity.calendar.created'),
    )
    emit('saved')
  } catch (e) {
    serverError.value = activityErrorMessage(e, t)
  } finally {
    submitting.value = false
  }
}
const dateClass =
  'block h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-fg focus:border-primary-600 focus:outline-none focus:ring-1 focus:ring-primary-600'
</script>

<template>
  <BaseModal
    :open="open"
    :title="
      isEdit ? t('teacherActivity.calendar.editTitle') : t('teacherActivity.calendar.addTitle')
    "
    persistent
    @close="emit('close')"
  >
    <form id="calendar-form" class="space-y-4" novalidate @submit.prevent="submit">
      <BaseSelect
        v-if="scopeOptions.length > 1 || isEdit"
        v-model="scope"
        :label="t('teacherActivity.calendar.scopeLabel')"
        :options="scopeOptions"
        :disabled="isEdit"
        data-testid="calendar-scope"
      />
      <BaseInput
        v-model="title"
        :label="t('teacherActivity.calendar.titleLabel')"
        :error="submitted ? errors.title : undefined"
        :maxlength="120"
        required
        data-testid="calendar-title"
      />
      <BaseSelect
        v-model="kind"
        :label="t('teacherActivity.calendar.kindLabel')"
        :options="kindOptions"
        :searchable="false"
        data-testid="calendar-kind"
      />
      <div class="grid gap-3 sm:grid-cols-2">
        <div>
          <label for="cal-from" class="mb-1.5 block text-sm font-medium text-fg">
            {{ t('teacherActivity.form.from') }}
          </label>
          <input
            id="cal-from"
            v-model="from"
            type="date"
            :class="dateClass"
            data-testid="calendar-from"
          />
          <p v-if="submitted && errors.from" class="mt-1 text-xs text-danger" role="alert">
            {{ errors.from }}
          </p>
        </div>
        <div>
          <label for="cal-to" class="mb-1.5 block text-sm font-medium text-fg">
            {{ t('teacherActivity.form.to') }}
          </label>
          <input
            id="cal-to"
            v-model="to"
            type="date"
            :min="from || undefined"
            :class="dateClass"
            data-testid="calendar-to"
          />
          <p v-if="submitted && errors.to" class="mt-1 text-xs text-danger" role="alert">
            {{ errors.to }}
          </p>
        </div>
      </div>
      <p v-if="serverError" class="text-sm text-danger" role="alert" data-testid="calendar-error">
        {{ serverError }}
      </p>
    </form>
    <template #footer>
      <BaseButton variant="secondary" @click="emit('close')">{{ t('common.cancel') }}</BaseButton>
      <BaseButton
        type="submit"
        form="calendar-form"
        :loading="submitting"
        data-testid="calendar-save"
      >
        {{ t('common.save') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
