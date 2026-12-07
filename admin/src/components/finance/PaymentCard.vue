<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus } from 'lucide-vue-next'
import type { PayMethod } from '@/api/finance.api'
import BaseButton from '@/components/ui/BaseButton.vue'
import type { useCashierPayment } from '@/composables/useCashierPayment'
import { financeErrorMessage } from '@/utils/financeErrors'
import { MAX_PAYMENT_SOM, formatSom } from '@/utils/money'
import { formatDayTimeTashkent } from '@/utils/financeFormat'
import BalanceText from './BalanceText.vue'
import MoneyInput from './MoneyInput.vue'
import StudentPicker from './StudentPicker.vue'

/** Kassa: "To'lov qabul qilish" kartasi. Holat va qoidalar `useCashierPayment` da. */
const props = defineProps<{
  pay: ReturnType<typeof useCashierPayment>
  /** Yozish bloklangan sababi (ruxsat yo'q / maktab tanlanmagan / moliya o'chiq) */
  blockedReason?: string | null
}>()

const { t } = useI18n()
const {
  student,
  amount,
  method,
  note,
  submitting,
  error,
  duplicate,
  amountError,
  canSubmit,
  balanceAfter,
  retryable,
} = props.pay

const noteOpen = ref(false)
const blocked = computed(() => !!props.blockedReason)

const METHODS: PayMethod[] = ['cash', 'card_terminal', 'bank']

interface Chip {
  key: string
  label: string
  value: number
}
/** 1 oy = shartnoma summasi (chegirma bo'lsa foiz ayriladi, 100 so'mga pastga yaxlitlanadi) */
function monthNet(): number {
  const c = student.value?.activeContract
  if (!c) return 0
  if (!c.discountPercent) return c.monthlyAmount
  const net = (c.monthlyAmount * (10000 - Math.round(c.discountPercent * 100))) / 10000
  return Math.floor(net / 100) * 100
}
const chips = computed<Chip[]>(() => {
  const st = student.value
  if (!st) return []
  const out: Chip[] = []
  if (st.balance > 0)
    out.push({ key: 'debt', label: t('finance.cash.chipDebt'), value: st.balance })
  const m = monthNet()
  if (m > 0) {
    out.push({ key: 'm1', label: t('finance.cash.chipMonths', { n: 1 }), value: m })
    out.push({ key: 'm2', label: t('finance.cash.chipMonths', { n: 2 }), value: m * 2 })
  }
  return out
})

const methodLabel = computed(() => t(`finance.methods.${method.value}`))
const errorText = computed(() => (error.value ? financeErrorMessage(error.value, t) : ''))
const submitLabel = computed(() =>
  retryable.value ? t('finance.cash.retry') : t('finance.cash.submit'),
)

function submit() {
  void props.pay.submit(false)
}
</script>

<template>
  <section
    class="rounded-xl border border-border bg-surface p-4 shadow-card sm:p-5"
    :aria-labelledby="'pay-title'"
    data-testid="payment-card"
  >
    <h2 id="pay-title" class="mb-4 text-base font-semibold text-fg">
      {{ t('finance.cash.payTitle') }}
    </h2>

    <p
      v-if="blockedReason"
      class="mb-4 rounded-lg bg-warning-soft p-3 text-sm text-warning"
      role="status"
      data-testid="pay-blocked"
    >
      {{ blockedReason }}
    </p>

    <div class="space-y-4">
      <StudentPicker
        :model-value="student"
        :disabled="blocked"
        @update:model-value="pay.selectStudent"
      />

      <template v-if="student">
        <MoneyInput
          v-model="amount"
          :label="t('finance.cash.amount')"
          :disabled="blocked || submitting"
          :max="MAX_PAYMENT_SOM"
          :suffix="t('finance.money.unit')"
          large
        />

        <div v-if="chips.length" class="flex flex-wrap gap-2" data-testid="amount-chips">
          <button
            v-for="c in chips"
            :key="c.key"
            type="button"
            class="rounded-full border border-border bg-surface px-3 py-1.5 text-sm text-fg transition-colors hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500 disabled:cursor-not-allowed disabled:opacity-50"
            :disabled="blocked || submitting || c.value > MAX_PAYMENT_SOM"
            :data-testid="`chip-${c.key}`"
            @click="amount = c.value"
          >
            {{ c.label }} · {{ formatSom(c.value) }}
          </button>
        </div>

        <div>
          <p id="method-label" class="mb-1.5 text-sm font-medium text-fg">
            {{ t('finance.cash.method') }}
          </p>
          <div
            class="inline-flex w-full rounded-lg bg-surface-muted p-1 sm:w-auto"
            role="radiogroup"
            aria-labelledby="method-label"
          >
            <button
              v-for="m in METHODS"
              :key="m"
              type="button"
              role="radio"
              :aria-checked="method === m"
              :disabled="blocked || submitting"
              class="flex-1 rounded-md px-4 py-2 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500 sm:flex-none"
              :class="
                method === m
                  ? 'bg-surface text-primary-700 shadow-card'
                  : 'text-fg-muted hover:text-fg'
              "
              :data-testid="`method-${m}`"
              @click="method = m"
            >
              {{ t(`finance.methods.${m}`) }}
            </button>
          </div>
        </div>

        <div>
          <button
            v-if="!noteOpen"
            type="button"
            class="inline-flex items-center gap-1 text-sm font-medium text-primary-700 hover:underline"
            data-testid="note-toggle"
            @click="noteOpen = true"
          >
            <Plus class="h-4 w-4" aria-hidden="true" />
            {{ t('finance.cash.addNote') }}
          </button>
          <div v-else>
            <label for="pay-note" class="mb-1.5 block text-sm font-medium text-fg">
              {{ t('finance.cash.note') }}
            </label>
            <input
              id="pay-note"
              v-model="note"
              type="text"
              maxlength="300"
              :disabled="blocked || submitting"
              :placeholder="t('finance.cash.notePlaceholder')"
              class="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-fg outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/30"
              data-testid="pay-note"
            />
          </div>
        </div>

        <div
          v-if="duplicate"
          class="rounded-lg border border-warning/40 bg-warning-soft p-3 text-sm text-fg"
          role="alert"
          data-testid="duplicate-warning"
        >
          <p>
            <strong class="text-warning">{{ t('finance.cash.duplicateTitle') }}</strong>
            {{
              t('finance.cash.duplicateText', {
                name: student.fullName,
                receipt: duplicate.receiptNo || '—',
                time: formatDayTimeTashkent(duplicate.createdAt),
              })
            }}
          </p>
          <div class="mt-3 flex flex-wrap gap-2">
            <BaseButton
              :loading="submitting"
              data-testid="duplicate-confirm"
              @click="pay.submit(true)"
            >
              {{ t('finance.cash.duplicateConfirm') }}
            </BaseButton>
            <BaseButton variant="secondary" :disabled="submitting" @click="pay.dismissDuplicate()">
              {{ t('common.cancel') }}
            </BaseButton>
          </div>
        </div>

        <p
          v-if="errorText"
          class="whitespace-pre-line rounded-lg bg-danger-soft p-3 text-sm text-danger"
          role="alert"
          data-testid="pay-error"
        >
          {{ errorText }}
          <span v-if="retryable" class="mt-1 block text-fg-muted">
            {{ t('finance.cash.retryHint') }}
          </span>
        </p>

        <div
          class="flex flex-col gap-3 rounded-xl bg-surface-muted p-3 sm:flex-row sm:items-center sm:justify-between"
          data-testid="pay-footer"
        >
          <p class="text-sm text-fg-muted" aria-live="polite">
            <template v-if="amount !== null && !amountError">
              {{ t('finance.cash.willReceive') }}
              <strong class="text-fg tabular-nums">
                {{ formatSom(amount) }} {{ t('finance.money.unit') }}
              </strong>
              · {{ methodLabel }}
              <template v-if="balanceAfter !== null">
                · {{ t('finance.cash.balanceAfter') }}
                <BalanceText :balance="balanceAfter" />
              </template>
            </template>
            <template v-else>{{ t('finance.cash.enterAmount') }}</template>
          </p>
          <BaseButton
            :loading="submitting"
            :disabled="blocked || !canSubmit || !!duplicate"
            class="min-h-11 sm:min-w-48"
            data-testid="pay-submit"
            @click="submit"
          >
            {{ submitLabel }}
          </BaseButton>
        </div>
      </template>
    </div>
  </section>
</template>
