<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { teacherActivityApi, type LeaveEntry } from '@/api/teacherActivity.api'
import { teachersApi } from '@/api/teachers.api'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import { useToast } from '@/composables/useToast'
import { activityErrorMessage } from '@/utils/teacherActivity'

const props = defineProps<{
  open: boolean
  /** Tahrirlash rejimi */
  entry?: LeaveEntry | null
  /** Yangi ta'til uchun oldindan tanlangan o'qituvchi */
  preset?: { id: string; name: string } | null
  defaultDate: string
}>()
const emit = defineEmits<{ close: []; saved: [] }>()

const { t } = useI18n()
const toast = useToast()
const MAX_REASON = 200

const teacherId = ref('')
const from = ref('')
const to = ref('')
const reason = ref('')
const options = ref<{ value: string; label: string }[]>([])
const submitting = ref(false)
const submitted = ref(false)
const serverError = ref('')
const isEdit = computed(() => !!props.entry)

watch(
  () => props.open,
  async (o) => {
    if (!o) return
    submitted.value = false
    serverError.value = ''
    teacherId.value = props.entry?.teacherId ?? props.preset?.id ?? ''
    from.value = props.entry?.from ?? props.defaultDate
    to.value = props.entry?.to ?? props.defaultDate
    reason.value = props.entry?.reason ?? ''
    if (isEdit.value) {
      options.value = [{ value: props.entry!.teacherId, label: props.entry!.teacherName ?? '' }]
      return
    }
    options.value = props.preset ? [{ value: props.preset.id, label: props.preset.name }] : []
    try {
      const res = await teachersApi.list({ limit: 100, isActive: true })
      options.value = res.items.map((x) => ({ value: x.id, label: x.fullName }))
    } catch {
      // ro'yxat yuklanmasa: oldindan tanlangan o'qituvchi bilan davom etamiz
    }
  },
  { immediate: true },
)

const errors = computed(() => {
  const e: { teacher?: string; from?: string; to?: string; reason?: string } = {}
  if (!teacherId.value) e.teacher = t('validation.required')
  if (!from.value) e.from = t('validation.required')
  if (!to.value) e.to = t('validation.required')
  if (from.value && to.value && from.value > to.value) e.to = t('teacherActivity.form.orderError')
  if (reason.value.length > MAX_REASON)
    e.reason = t('teacherActivity.form.reasonTooLong', { n: MAX_REASON })
  return e
})

async function submit() {
  submitted.value = true
  serverError.value = ''
  if (Object.keys(errors.value).length) return
  submitting.value = true
  try {
    const text = reason.value.trim()
    if (props.entry) {
      await teacherActivityApi.updateLeave(props.entry.id, {
        from: from.value,
        to: to.value,
        reason: text || null,
      })
    } else {
      await teacherActivityApi.createLeave({
        teacherId: teacherId.value,
        from: from.value,
        to: to.value,
        ...(text ? { reason: text } : {}),
      })
    }
    toast.success(
      t(isEdit.value ? 'teacherActivity.leaves.updated' : 'teacherActivity.leaves.created'),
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
    :title="isEdit ? t('teacherActivity.leaves.editTitle') : t('teacherActivity.leaves.addTitle')"
    :description="t('teacherActivity.leaves.hint')"
    persistent
    @close="emit('close')"
  >
    <form id="leave-form" class="space-y-4" novalidate @submit.prevent="submit">
      <BaseSelect
        v-model="teacherId"
        :label="t('teacherActivity.leaves.teacher')"
        :options="options"
        :disabled="isEdit || !!preset"
        :error="submitted ? errors.teacher : undefined"
        required
        data-testid="leave-teacher"
      />
      <div class="grid gap-3 sm:grid-cols-2">
        <div>
          <label for="leave-from" class="mb-1.5 block text-sm font-medium text-fg">
            {{ t('teacherActivity.form.from') }}
          </label>
          <input
            id="leave-from"
            v-model="from"
            type="date"
            :class="dateClass"
            data-testid="leave-from"
          />
          <p v-if="submitted && errors.from" class="mt-1 text-xs text-danger" role="alert">
            {{ errors.from }}
          </p>
        </div>
        <div>
          <label for="leave-to" class="mb-1.5 block text-sm font-medium text-fg">
            {{ t('teacherActivity.form.to') }}
          </label>
          <input
            id="leave-to"
            v-model="to"
            type="date"
            :min="from || undefined"
            :class="dateClass"
            data-testid="leave-to"
          />
          <p v-if="submitted && errors.to" class="mt-1 text-xs text-danger" role="alert">
            {{ errors.to }}
          </p>
        </div>
      </div>
      <div>
        <label for="leave-reason" class="mb-1.5 block text-sm font-medium text-fg">
          {{ t('teacherActivity.leaves.reason') }}
        </label>
        <textarea
          id="leave-reason"
          v-model="reason"
          rows="2"
          :maxlength="MAX_REASON"
          class="block w-full resize-y rounded-lg border border-border bg-surface px-3 py-2 text-sm text-fg focus:border-primary-600 focus:outline-none focus:ring-1 focus:ring-primary-600"
          data-testid="leave-reason"
        />
        <p v-if="submitted && errors.reason" class="mt-1 text-xs text-danger" role="alert">
          {{ errors.reason }}
        </p>
      </div>
      <p v-if="serverError" class="text-sm text-danger" role="alert" data-testid="leave-error">
        {{ serverError }}
      </p>
    </form>
    <template #footer>
      <BaseButton variant="secondary" @click="emit('close')">{{ t('common.cancel') }}</BaseButton>
      <BaseButton type="submit" form="leave-form" :loading="submitting" data-testid="leave-save">
        {{ t('common.save') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
