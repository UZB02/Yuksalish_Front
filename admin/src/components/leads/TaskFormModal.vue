<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { leadsApi, LEAD_TASK_TYPES } from '@/api/leads.api'
import type { LeadTask, LeadTaskType } from '@/api/leads.api'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import type { SelectOption } from '@/components/ui/BaseSelect.vue'
import { useToast } from '@/composables/useToast'
import { detailedErrorMessage } from '@/utils/errors'
import { localAt, localToIso } from '@/utils/leads'

const props = defineProps<{ open: boolean; leadId: string | null; subtitle?: string }>()
const emit = defineEmits<{ close: []; saved: [task: LeadTask] }>()

const { t } = useI18n()
const toast = useToast()
const type = ref<LeadTaskType>('call')
const dueAt = ref('')
const note = ref('')
const error = ref(false)
const saving = ref(false)

watch(
  () => props.open,
  (o) => {
    if (o) {
      type.value = 'call'
      dueAt.value = localAt(new Date(), 1, 10)
      note.value = ''
      error.value = false
    }
  },
  { immediate: true },
)

const typeOptions = computed<SelectOption[]>(() =>
  LEAD_TASK_TYPES.map((x) => ({ value: x, label: t(`leads.taskTypes.${x}`) })),
)

async function save() {
  if (!props.leadId) return
  if (!dueAt.value) {
    error.value = true
    return
  }
  saving.value = true
  try {
    const task = await leadsApi.addTask(props.leadId, {
      type: type.value,
      dueAt: localToIso(dueAt.value),
      note: note.value.trim(),
    })
    toast.success(t('leads.task.added'))
    emit('saved', task)
  } catch (e) {
    toast.error(detailedErrorMessage(e, t))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <BaseModal
    :open="open"
    :title="t('leads.task.addTitle')"
    :description="subtitle"
    size="sm"
    @close="emit('close')"
  >
    <form id="task-add-form" class="space-y-4" novalidate @submit.prevent="save">
      <BaseSelect v-model="type" :label="t('leads.task.type')" :options="typeOptions" />
      <BaseInput
        v-model="dueAt"
        type="datetime-local"
        :label="t('leads.task.dueAt')"
        required
        :error="error ? t('leads.form.required') : undefined"
      />
      <BaseInput v-model="note" :label="t('leads.task.note')" maxlength="500" />
    </form>
    <template #footer>
      <BaseButton variant="secondary" :disabled="saving" @click="emit('close')">
        {{ t('common.cancel') }}
      </BaseButton>
      <BaseButton type="submit" form="task-add-form" :loading="saving">
        {{ t('common.save') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
