<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { financeApi, type ContractAmendment, type NeedsRecalc } from '@/api/finance.api'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { financeErrorMessage } from '@/utils/financeErrors'
import { formatSom, validateSom } from '@/utils/money'
import { todayTashkent } from '@/utils/scoring'
import MoneyInput from './MoneyInput.vue'

/**
 * "Summani yangilash" (qo'shimcha kelishuv, finance.manage): YYYY-MM dan boshlab yangi oylik summa.
 * O'tgan oyga ta'sir qilsa server `needsRecalc` qaytaradi — qayta hisob oqimi chaqiruvchida.
 */
const props = defineProps<{
  open: boolean
  contractId: string
  contractNumber: string
  currentAmount: number
}>()
const emit = defineEmits<{ close: []; done: [res: ContractAmendment & NeedsRecalc] }>()

const { t } = useI18n()
const reasonId = useId()
const from = ref('')
const amount = ref<number | null>(null)
const reason = ref('')
const submitting = ref(false)
const serverError = ref('')

watch(
  () => props.open,
  (o) => {
    if (!o) return
    from.value = todayTashkent().slice(0, 7)
    amount.value = null
    reason.value = ''
    serverError.value = ''
    submitting.value = false
  },
  { immediate: true },
)

const trimmed = computed(() => reason.value.trim())
const reasonOk = computed(() => trimmed.value.length >= 3 && trimmed.value.length <= 300)
const fromOk = computed(() => /^\d{4}-(0[1-9]|1[0-2])$/.test(from.value))
const valid = computed(
  () =>
    fromOk.value &&
    reasonOk.value &&
    amount.value !== null &&
    validateSom(amount.value) === null &&
    amount.value !== props.currentAmount,
)

async function onSubmit() {
  if (!valid.value || submitting.value || amount.value === null) return
  submitting.value = true
  serverError.value = ''
  try {
    const res = await financeApi.createAmendment(props.contractId, {
      effectiveFrom: from.value,
      monthlyAmount: amount.value,
      reason: trimmed.value,
    })
    emit('done', res)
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
    :title="t('finance.amendment.title')"
    :description="`${contractNumber} · ${t('finance.amendment.current', { amount: formatSom(currentAmount) })}`"
    size="sm"
    persistent
    @close="emit('close')"
  >
    <form class="space-y-3" @submit.prevent="onSubmit">
      <BaseInput
        v-model="from"
        type="month"
        :label="t('finance.amendment.from')"
        :hint="t('finance.amendment.fromHint')"
        required
        :disabled="submitting"
        data-testid="amendment-from"
      />
      <MoneyInput
        v-model="amount"
        :label="t('finance.amendment.newAmount')"
        :suffix="t('finance.money.unit')"
        :disabled="submitting"
      />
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
          data-testid="amendment-reason"
        />
        <p v-if="reason !== '' && !reasonOk" class="mt-1 text-sm text-danger">
          {{ t('finance.reverse.reasonRule') }}
        </p>
      </div>
      <p
        v-if="serverError"
        class="whitespace-pre-line rounded-lg bg-danger-soft p-3 text-sm text-danger"
        role="alert"
        data-testid="amendment-error"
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
        data-testid="amendment-submit"
        @click="onSubmit"
      >
        {{ t('finance.amendment.confirm') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
