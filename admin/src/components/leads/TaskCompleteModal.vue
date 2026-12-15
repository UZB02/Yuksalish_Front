<script setup lang="ts">
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { LEAD_CALL_OUTCOMES, LEAD_TASK_TYPES } from '@/api/leads.api'
import type { LeadTask } from '@/api/leads.api'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import type { SelectOption } from '@/components/ui/BaseSelect.vue'
import { useTaskComplete } from '@/composables/useTaskComplete'
import { useToast } from '@/composables/useToast'
import { detailedErrorMessage } from '@/utils/errors'

const props = defineProps<{
  /** null = yopiq */
  task: Pick<LeadTask, 'id' | 'type'> | null
  /** Sarlavha ostida: "Sardor Aliyev - Qayta qo'ng'iroq" */
  subtitle?: string
}>()
const emit = defineEmits<{ close: []; done: [next: LeadTask | null]; already: [] }>()

const { t } = useI18n()
const toast = useToast()
const tc = useTaskComplete()
const { form, errors } = tc

watch(
  () => props.task,
  (task) => {
    if (task) tc.begin(task)
    else tc.cancel()
  },
  { immediate: true },
)

const typeOptions = computed<SelectOption[]>(() =>
  LEAD_TASK_TYPES.map((x) => ({ value: x, label: t(`leads.taskTypes.${x}`) })),
)
const isCall = computed(() => props.task?.type === 'call')

async function save() {
  const r = await tc.submit()
  if (r.status === 'done') {
    toast.success(r.next ? t('leads.complete.doneWithNext') : t('leads.complete.done'))
    emit('done', r.next)
  } else if (r.status === 'already') {
    toast.info(t('leads.complete.already'))
    emit('already')
  } else if (r.status === 'error') {
    toast.error(detailedErrorMessage(r.error, t))
  }
}
</script>

<template>
  <BaseModal
    :open="!!task"
    :title="t('leads.complete.title')"
    :description="subtitle"
    size="md"
    @close="emit('close')"
  >
    <form id="task-complete-form" class="space-y-4" novalidate @submit.prevent="save">
      <div v-if="isCall">
        <p class="mb-1.5 text-sm font-medium text-fg">{{ t('leads.complete.outcome') }}</p>
        <div
          class="flex flex-wrap gap-2"
          role="radiogroup"
          :aria-label="t('leads.complete.outcome')"
        >
          <button
            v-for="o in LEAD_CALL_OUTCOMES"
            :key="o"
            type="button"
            role="radio"
            :aria-checked="form.outcome === o"
            class="rounded-lg border px-3 py-2 text-[13px] font-medium transition-colors"
            :class="
              form.outcome === o
                ? 'border-primary-500 bg-primary-50 text-primary-700'
                : 'border-border text-fg hover:bg-surface-muted'
            "
            :data-testid="`outcome-${o}`"
            @click="form.outcome = o"
          >
            {{ t(`leads.outcomes.${o}`) }}
          </button>
        </div>
        <p v-if="errors.outcome" class="mt-1 text-[13px] text-danger" role="alert">
          {{ t('leads.form.required') }}
        </p>
      </div>
      <div>
        <label for="task-result" class="mb-1.5 block text-sm font-medium text-fg">
          {{ t('leads.complete.result')
          }}<span class="ml-0.5 text-danger" aria-hidden="true">*</span>
        </label>
        <textarea
          id="task-result"
          v-model="form.result"
          rows="2"
          maxlength="1000"
          :placeholder="t('leads.complete.resultPlaceholder')"
          class="w-full rounded-lg border bg-surface px-3 py-2 text-sm text-fg placeholder:text-fg-muted/70 focus:border-primary-500"
          :class="errors.result ? 'border-danger' : 'border-border'"
          :aria-invalid="!!errors.result"
          data-testid="task-result"
        />
        <p v-if="errors.result" class="mt-1 text-[13px] text-danger" role="alert">
          {{ t('leads.form.required') }}
        </p>
      </div>
      <div class="rounded-lg border border-border p-3">
        <label class="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-fg">
          <input
            v-model="form.nextEnabled"
            type="checkbox"
            class="h-4 w-4 accent-primary-600"
            data-testid="next-toggle"
          />
          {{ t('leads.complete.next') }}
        </label>
        <p v-if="!form.nextEnabled" class="mt-1.5 text-[13px] text-warning">
          {{ t('leads.complete.noNextWarning') }}
        </p>
        <div v-else class="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <BaseSelect
            v-model="form.nextType"
            :label="t('leads.task.type')"
            :options="typeOptions"
          />
          <BaseInput
            v-model="form.nextDueAt"
            type="datetime-local"
            :label="t('leads.task.dueAt')"
            :error="errors.nextDueAt ? t('leads.form.required') : undefined"
          />
          <BaseInput
            v-model="form.nextNote"
            class="sm:col-span-2"
            :label="t('leads.task.note')"
            maxlength="500"
          />
        </div>
      </div>
    </form>
    <template #footer>
      <BaseButton variant="secondary" :disabled="tc.submitting.value" @click="emit('close')">
        {{ t('common.cancel') }}
      </BaseButton>
      <BaseButton
        type="submit"
        form="task-complete-form"
        :loading="tc.submitting.value"
        data-testid="task-complete-save"
      >
        {{ t('common.save') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
