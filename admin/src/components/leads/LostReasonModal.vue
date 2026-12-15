<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { isNextYearReason, plusDaysDate } from '@/utils/leads'

const props = defineProps<{
  open: boolean
  /** Lid ismi va qisqa izoh (sarlavha ostida) */
  leadName: string
  reasons: string[]
  loading?: boolean
}>()
const emit = defineEmits<{
  close: []
  confirm: [payload: { lostReason: string; lostNote?: string; remindAt?: string }]
}>()

const { t } = useI18n()
const reason = ref('')
const note = ref('')
const remindDate = ref('')
const error = ref('')

const needsRemind = computed(() => !!reason.value && isNextYearReason(reason.value))

watch(
  () => props.open,
  (o) => {
    if (o) {
      reason.value = ''
      note.value = ''
      remindDate.value = ''
      error.value = ''
    }
  },
)
watch(needsRemind, (v) => {
  // "Keyingi yilga": taxminiy eslatma sanasi (tahrirlash mumkin)
  if (v && !remindDate.value) remindDate.value = plusDaysDate(new Date(), 180)
})

function submit() {
  if (!reason.value) {
    error.value = t('leads.lost.reasonRequired')
    return
  }
  if (needsRemind.value && !remindDate.value) {
    error.value = t('leads.lost.remindRequired')
    return
  }
  emit('confirm', {
    lostReason: reason.value,
    lostNote: note.value.trim() || undefined,
    remindAt: needsRemind.value
      ? new Date(`${remindDate.value}T09:00:00`).toISOString()
      : undefined,
  })
}
</script>

<template>
  <BaseModal
    :open="open"
    :title="t('leads.lost.title')"
    :description="leadName"
    size="sm"
    @close="emit('close')"
  >
    <form id="lost-form" class="space-y-4" @submit.prevent="submit">
      <fieldset>
        <legend class="mb-2 text-sm font-medium text-fg">{{ t('leads.lost.reason') }}</legend>
        <div class="space-y-1.5" role="radiogroup">
          <label
            v-for="r in reasons"
            :key="r"
            class="flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm"
            :class="
              reason === r
                ? 'border-primary-500 bg-primary-50 text-primary-700'
                : 'border-border text-fg hover:bg-surface-muted'
            "
          >
            <input
              v-model="reason"
              type="radio"
              name="lost-reason"
              :value="r"
              class="accent-primary-600"
            />
            {{ r }}
          </label>
        </div>
      </fieldset>
      <div v-if="needsRemind">
        <label for="lost-remind" class="mb-1.5 block text-sm font-medium text-fg">
          {{ t('leads.lost.remindAt') }}
        </label>
        <input
          id="lost-remind"
          v-model="remindDate"
          type="date"
          class="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-fg focus:border-primary-500"
        />
      </div>
      <div>
        <label for="lost-note" class="mb-1.5 block text-sm font-medium text-fg">
          {{ t('leads.lost.note') }}
        </label>
        <textarea
          id="lost-note"
          v-model="note"
          rows="2"
          maxlength="500"
          :placeholder="t('leads.lost.notePlaceholder')"
          class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-fg placeholder:text-fg-muted/70 focus:border-primary-500"
        />
      </div>
      <p v-if="error" class="text-[13px] text-danger" role="alert">{{ error }}</p>
    </form>
    <template #footer>
      <BaseButton variant="secondary" :disabled="loading" @click="emit('close')">
        {{ t('common.cancel') }}
      </BaseButton>
      <BaseButton type="submit" form="lost-form" variant="danger" :loading="loading">
        {{ t('leads.lost.submit') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
