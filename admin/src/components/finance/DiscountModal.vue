<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  financeApi,
  type DiscountKind,
  type FinanceDiscount,
  type NeedsRecalc,
} from '@/api/finance.api'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import { financeErrorMessage } from '@/utils/financeErrors'

/**
 * Chegirma qo'shish (FAQAT superadmin): foiz (0 < p <= 100, 2 kasr), 1–12 oy, tur, sabab 3–300.
 * Oylar shartnoma davridan (start..end, yo'q bo'lsa 12 oy) tanlanadi.
 */
const props = defineProps<{
  open: boolean
  contractId: string
  contractNumber: string
  startPeriod: string
  endPeriod: string | null
}>()
const emit = defineEmits<{ close: []; done: [res: FinanceDiscount & NeedsRecalc] }>()

const { t } = useI18n()
const reasonId = useId()
const KINDS: DiscountKind[] = ['sibling', 'staff_child', 'achievement', 'social', 'other']
const percent = ref('')
const kind = ref<DiscountKind>('sibling')
const periods = ref<string[]>([])
const reason = ref('')
const submitting = ref(false)
const serverError = ref('')

function addMonths(p: string, n: number): string {
  const [y, m] = p.split('-').map(Number) as [number, number]
  const idx = y * 12 + (m - 1) + n
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, '0')}`
}
const allPeriods = computed(() => {
  const out: string[] = []
  let p = props.startPeriod
  const last = props.endPeriod ?? addMonths(props.startPeriod, 11)
  while (p <= last && out.length < 24) {
    out.push(p)
    p = addMonths(p, 1)
  }
  return out
})

watch(
  () => props.open,
  (o) => {
    if (!o) return
    percent.value = ''
    kind.value = 'sibling'
    periods.value = []
    reason.value = ''
    serverError.value = ''
    submitting.value = false
  },
  { immediate: true },
)

const kindOptions = computed(() =>
  KINDS.map((k) => ({ value: k, label: t(`finance.discountKinds.${k}`) })),
)
const pct = computed(() =>
  percent.value.trim() === '' ? null : Number(percent.value.replace(',', '.')),
)
const pctOk = computed(
  () =>
    pct.value !== null &&
    Number.isFinite(pct.value) &&
    pct.value > 0 &&
    pct.value <= 100 &&
    Math.abs(pct.value * 100 - Math.round(pct.value * 100)) < 1e-6,
)
const trimmed = computed(() => reason.value.trim())
const reasonOk = computed(() => trimmed.value.length >= 3 && trimmed.value.length <= 300)
const periodsOk = computed(() => periods.value.length >= 1 && periods.value.length <= 12)
const valid = computed(() => pctOk.value && reasonOk.value && periodsOk.value)

function toggle(p: string) {
  periods.value = periods.value.includes(p)
    ? periods.value.filter((x) => x !== p)
    : [...periods.value, p].sort()
}

async function onSubmit() {
  if (!valid.value || submitting.value || pct.value === null) return
  submitting.value = true
  serverError.value = ''
  try {
    const res = await financeApi.createDiscount({
      contractId: props.contractId,
      percent: pct.value,
      periods: periods.value,
      kind: kind.value,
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
    :title="t('finance.discount.title')"
    :description="`${contractNumber} · ${t('finance.discount.superOnly')}`"
    persistent
    @close="emit('close')"
  >
    <form class="space-y-3" @submit.prevent="onSubmit">
      <div class="grid gap-3 sm:grid-cols-2">
        <BaseInput
          v-model="percent"
          inputmode="decimal"
          :label="t('finance.discount.percent')"
          :error="percent !== '' && !pctOk ? t('finance.discount.percentRule') : undefined"
          required
          :disabled="submitting"
          data-testid="discount-percent"
        />
        <BaseSelect
          v-model="kind"
          :label="t('finance.discount.kind')"
          :options="kindOptions"
          :disabled="submitting"
        />
      </div>
      <fieldset>
        <legend class="mb-1.5 text-sm font-medium text-fg">
          {{ t('finance.discount.periods') }}
        </legend>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="p in allPeriods"
            :key="p"
            type="button"
            :aria-pressed="periods.includes(p)"
            :disabled="submitting"
            class="h-8 rounded-lg border px-2.5 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
            :class="
              periods.includes(p)
                ? 'border-primary-600 bg-primary-100 text-primary-700'
                : 'border-border bg-surface text-fg-muted hover:text-fg'
            "
            data-testid="discount-period"
            @click="toggle(p)"
          >
            {{ p }}
          </button>
        </div>
        <p class="mt-1 text-xs text-fg-muted">{{ t('finance.discount.periodsHint') }}</p>
      </fieldset>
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
          data-testid="discount-reason"
        />
        <p v-if="reason !== '' && !reasonOk" class="mt-1 text-sm text-danger">
          {{ t('finance.reverse.reasonRule') }}
        </p>
      </div>
      <p
        v-if="serverError"
        class="whitespace-pre-line rounded-lg bg-danger-soft p-3 text-sm text-danger"
        role="alert"
        data-testid="discount-error"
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
        data-testid="discount-submit"
        @click="onSubmit"
      >
        {{ t('finance.discount.confirm') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
