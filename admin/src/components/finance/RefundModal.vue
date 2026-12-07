<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { financeApi, type PayMethod } from '@/api/finance.api'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { useIdempotencyKey } from '@/composables/useIdempotencyKey'
import { financeErrorMessage } from '@/utils/financeErrors'
import { MAX_PAYMENT_SOM, formatSom, validateSom } from '@/utils/money'
import MoneyInput from './MoneyInput.vue'

/**
 * Avansdan qaytarish (finance.approve): summa <= avans (<= 100 mln), usul, sabab 3–300, idempotencyKey.
 * Kalit: forma ochilganda bitta; summa/usul o'zgarsa yoki muvaffaqiyatdan keyin yangilanadi; xatodan
 * keyin qayta yuborish SHU kalit bilan. Server xabari (403/409) aynan ko'rsatiladi.
 */
const props = defineProps<{
  open: boolean
  studentId: string
  studentName: string
  advance: number
}>()
const emit = defineEmits<{ close: []; done: [] }>()

const { t } = useI18n()
const reasonId = useId()
const amount = ref<number | null>(null)
const method = ref<PayMethod>('cash')
const reason = ref('')
const submitting = ref(false)
const serverError = ref('')
const { key, rotate } = useIdempotencyKey(
  () => `${props.studentId}|${amount.value ?? ''}|${method.value}`,
)

const max = computed(() => Math.min(props.advance, MAX_PAYMENT_SOM))
const METHODS: PayMethod[] = ['cash', 'card_terminal', 'bank']

watch(
  () => props.open,
  (o) => {
    if (o) {
      amount.value = null
      method.value = 'cash'
      reason.value = ''
      serverError.value = ''
      submitting.value = false
      rotate()
    }
  },
)

const trimmed = computed(() => reason.value.trim())
const reasonOk = computed(() => trimmed.value.length >= 3 && trimmed.value.length <= 300)
const valid = computed(
  () => amount.value !== null && validateSom(amount.value, max.value) === null && reasonOk.value,
)

async function onSubmit() {
  if (submitting.value || !valid.value || amount.value === null) return
  submitting.value = true
  serverError.value = ''
  try {
    await financeApi.createRefund({
      studentId: props.studentId,
      amount: amount.value,
      method: method.value,
      reason: trimmed.value,
      idempotencyKey: key.value,
    })
    rotate()
    emit('done')
    emit('close')
  } catch (e) {
    // Kalit o'zgarmaydi: tarmoq/5xx dan keyin qayta yuborish shu kalit bilan
    serverError.value = financeErrorMessage(e, t)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <BaseModal
    :open="open"
    :title="t('finance.refund.title')"
    :description="`${studentName} · ${t('finance.refund.advance', { amount: formatSom(advance) })}`"
    size="sm"
    persistent
    @close="emit('close')"
  >
    <form class="space-y-3" @submit.prevent="onSubmit">
      <MoneyInput
        v-model="amount"
        :label="t('finance.refund.amount')"
        :max="max"
        :suffix="t('finance.money.unit')"
        :disabled="submitting"
      />
      <div>
        <p id="refund-method" class="mb-1.5 text-sm font-medium text-fg">
          {{ t('finance.cash.method') }}
        </p>
        <div
          class="flex rounded-lg bg-surface-muted p-1"
          role="radiogroup"
          aria-labelledby="refund-method"
        >
          <button
            v-for="m in METHODS"
            :key="m"
            type="button"
            role="radio"
            :aria-checked="method === m"
            :disabled="submitting"
            class="flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
            :class="
              method === m
                ? 'bg-surface text-primary-700 shadow-card'
                : 'text-fg-muted hover:text-fg'
            "
            @click="method = m"
          >
            {{ t(`finance.methods.${m}`) }}
          </button>
        </div>
      </div>
      <div>
        <label :for="reasonId" class="mb-1.5 block text-sm font-medium text-fg">
          {{ t('finance.reverse.reason') }}
        </label>
        <textarea
          :id="reasonId"
          v-model="reason"
          rows="2"
          maxlength="300"
          class="w-full rounded-lg border border-border bg-surface p-3 text-sm text-fg outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/30"
          data-testid="refund-reason"
        />
        <p v-if="reason !== '' && !reasonOk" class="mt-1 text-sm text-danger">
          {{ t('finance.reverse.reasonRule') }}
        </p>
      </div>
      <p
        v-if="serverError"
        class="whitespace-pre-line rounded-lg bg-danger-soft p-3 text-sm text-danger"
        role="alert"
        data-testid="refund-error"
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
        :loading="submitting"
        :disabled="!valid || submitting"
        data-testid="refund-submit"
        @click="onSubmit"
      >
        {{ t('finance.refund.confirm') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
