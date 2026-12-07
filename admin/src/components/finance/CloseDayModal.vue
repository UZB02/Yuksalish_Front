<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { useConfirm } from '@/composables/useConfirm'
import { financeErrorMessage } from '@/utils/financeErrors'
import { MAX_PAYMENT_SOM, formatSignedSom, formatSom } from '@/utils/money'
import MoneyInput from './MoneyInput.vue'

/**
 * Kassa kunini yopish: sanalgan naqd (backend `countedCash`, 0 dan) + izoh. Yuborishdan oldin
 * ConfirmDialog (kutilgan naqd, sanalgan va farq ko'rsatiladi). Server xabari aynan ko'rsatiladi.
 */
const props = defineProps<{
  open: boolean
  /** Jurnaldan kutilgan naqd (kassirning shu kungi naqd yozuvlari) */
  expectedCash: number
  submit: (countedCash: number, note: string | null) => Promise<unknown>
}>()
const emit = defineEmits<{ close: []; done: [] }>()

const { t } = useI18n()
const { confirm } = useConfirm()
const noteId = useId()
const counted = ref<number | null>(null)
const note = ref('')
const submitting = ref(false)
const serverError = ref('')

watch(
  () => props.open,
  (o) => {
    if (o) {
      counted.value = null
      note.value = ''
      serverError.value = ''
      submitting.value = false
    }
  },
)

const diff = computed(() => (counted.value === null ? null : counted.value - props.expectedCash))
const valid = computed(
  () => counted.value !== null && counted.value >= 0 && counted.value <= MAX_PAYMENT_SOM * 100,
)

async function onSubmit() {
  if (submitting.value || !valid.value || counted.value === null) return
  const ok = await confirm({
    title: t('finance.closeDay.confirmTitle'),
    message: t('finance.closeDay.confirmText', {
      expected: formatSom(props.expectedCash),
      counted: formatSom(counted.value),
      diff: formatSignedSom(counted.value - props.expectedCash),
    }),
    confirmText: t('finance.closeDay.confirm'),
  })
  if (!ok || submitting.value) return
  submitting.value = true
  serverError.value = ''
  try {
    await props.submit(counted.value, note.value.trim() || null)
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
    :title="t('finance.closeDay.title')"
    :description="t('finance.closeDay.description')"
    size="sm"
    persistent
    @close="emit('close')"
  >
    <form class="space-y-3" @submit.prevent="onSubmit">
      <dl class="rounded-lg bg-surface-muted p-3 text-sm">
        <div class="flex justify-between gap-3">
          <dt class="text-fg-muted">{{ t('finance.closeDay.expected') }}</dt>
          <dd class="font-semibold tabular-nums text-fg" data-testid="close-expected">
            {{ formatSom(expectedCash) }} {{ t('finance.money.unit') }}
          </dd>
        </div>
        <div v-if="diff !== null" class="mt-1 flex justify-between gap-3">
          <dt class="text-fg-muted">{{ t('finance.closeDay.diff') }}</dt>
          <dd
            class="font-semibold tabular-nums"
            :class="diff === 0 ? 'text-success' : 'text-danger'"
            data-testid="close-diff"
          >
            {{ diff === 0 ? t('finance.closeDay.diffZero') : formatSignedSom(diff) }}
          </dd>
        </div>
      </dl>
      <MoneyInput
        v-model="counted"
        :label="t('finance.closeDay.counted')"
        :min="0"
        :max="MAX_PAYMENT_SOM * 100"
        :suffix="t('finance.money.unit')"
        :disabled="submitting"
      />
      <div>
        <label :for="noteId" class="mb-1.5 block text-sm font-medium text-fg">
          {{ t('finance.cash.note') }}
        </label>
        <input
          :id="noteId"
          v-model="note"
          type="text"
          maxlength="300"
          class="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-fg outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/30"
        />
      </div>
      <p
        v-if="serverError"
        class="whitespace-pre-line rounded-lg bg-danger-soft p-3 text-sm text-danger"
        role="alert"
        data-testid="close-error"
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
        data-testid="close-submit"
        @click="onSubmit"
      >
        {{ t('finance.closeDay.submit') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
