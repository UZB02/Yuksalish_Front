<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { financeErrorMessage } from '@/utils/financeErrors'

/**
 * Storno (yozuvni teskari yozuv bilan bekor qilish) / qaytarish uchun sabab oynasi: sabab 3–300 belgi.
 * Server rad etsa (403/409) uning sababi AYNAN ko'rsatiladi va oyna ochiq qoladi.
 */
const props = defineProps<{
  open: boolean
  title: string
  /** Qisqa tavsif: "K-2026-000318 · Karimov Jasur · 3 500 000 so'm" */
  description?: string
  confirmText: string
  submit: (reason: string) => Promise<unknown>
}>()
const emit = defineEmits<{ close: []; done: [] }>()

const { t } = useI18n()
const reasonId = useId()
const reason = ref('')
const submitting = ref(false)
const serverError = ref('')

watch(
  () => props.open,
  (o) => {
    if (o) {
      reason.value = ''
      serverError.value = ''
      submitting.value = false
    }
  },
)

const trimmed = computed(() => reason.value.trim())
const valid = computed(() => trimmed.value.length >= 3 && trimmed.value.length <= 300)
const fieldError = computed(() =>
  reason.value !== '' && !valid.value ? t('finance.reverse.reasonRule') : '',
)

async function onSubmit() {
  if (submitting.value || !valid.value) return
  submitting.value = true
  serverError.value = ''
  try {
    await props.submit(trimmed.value)
    emit('done')
    emit('close')
  } catch (e) {
    serverError.value = financeErrorMessage(e, t)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <BaseModal
    :open="open"
    :title="title"
    :description="description"
    size="sm"
    persistent
    @close="emit('close')"
  >
    <form class="space-y-3" @submit.prevent="onSubmit">
      <div>
        <label :for="reasonId" class="mb-1.5 block text-sm font-medium text-fg">
          {{ t('finance.reverse.reason') }}
        </label>
        <textarea
          :id="reasonId"
          v-model="reason"
          rows="3"
          maxlength="300"
          class="w-full rounded-lg border bg-surface p-3 text-sm text-fg outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/30"
          :class="fieldError ? 'border-danger' : 'border-border'"
          :aria-invalid="fieldError ? 'true' : undefined"
          :placeholder="t('finance.reverse.reasonPlaceholder')"
          data-testid="reverse-reason"
        />
        <p v-if="fieldError" class="mt-1 text-sm text-danger">{{ fieldError }}</p>
      </div>
      <p
        v-if="serverError"
        class="whitespace-pre-line rounded-lg bg-danger-soft p-3 text-sm text-danger"
        role="alert"
        data-testid="reverse-error"
      >
        {{ serverError }}
      </p>
      <button type="submit" class="hidden" tabindex="-1" aria-hidden="true" />
    </form>
    <template #footer>
      <BaseButton variant="secondary" :disabled="submitting" @click="emit('close')">
        {{ t('common.cancel') }}
      </BaseButton>
      <BaseButton
        variant="danger"
        :loading="submitting"
        :disabled="!valid || submitting"
        data-testid="reverse-submit"
        @click="onSubmit"
      >
        {{ confirmText }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
