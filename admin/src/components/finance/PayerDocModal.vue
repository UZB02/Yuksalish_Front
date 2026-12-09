<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { financeApi, type PayerDocBody, type PayerDocMasked } from '@/api/finance.api'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { financeErrorMessage } from '@/utils/financeErrors'

/**
 * To'lovchi hujjati (PINFL / pasport) kiritish, finance.manage. To'liq qiymat faqat shu oyna
 * ochiq turganda xotirada; yopilganda yoki saqlanganda tozalanadi. Ekranda faqat maska ko'rinadi.
 * Bo'sh maydon = o'zgarmaydi; "O'chirish" belgisi = null yuboriladi.
 */
const props = defineProps<{
  open: boolean
  contractId: string
  contractNumber: string
  fields: { pinfl: boolean; passport: boolean }
  masked: PayerDocMasked
}>()
const emit = defineEmits<{ close: []; done: [masked: PayerDocMasked] }>()

const { t } = useI18n()
const pinfl = ref('')
const passport = ref('')
const submitting = ref(false)
const serverError = ref('')

watch(
  () => props.open,
  () => {
    pinfl.value = ''
    passport.value = ''
    serverError.value = ''
    submitting.value = false
  },
  { immediate: true },
)

const PINFL_RE = /^\d{14}$/
const PASSPORT_RE = /^[A-Z]{2}\d{7}$/
const passportUp = computed(() => passport.value.trim().toUpperCase())
const pinflErr = computed(() =>
  pinfl.value !== '' && !PINFL_RE.test(pinfl.value.trim()) ? t('finance.payerDoc.pinflRule') : '',
)
const passportErr = computed(() =>
  passport.value !== '' && !PASSPORT_RE.test(passportUp.value)
    ? t('finance.payerDoc.passportRule')
    : '',
)
const dirty = computed(() => pinfl.value.trim() !== '' || passport.value.trim() !== '')
const valid = computed(() => dirty.value && !pinflErr.value && !passportErr.value)

async function send(body: PayerDocBody) {
  if (submitting.value) return
  submitting.value = true
  serverError.value = ''
  try {
    const masked = await financeApi.setPayerDoc(props.contractId, body)
    pinfl.value = ''
    passport.value = ''
    emit('done', masked)
    emit('close')
  } catch (e) {
    serverError.value = financeErrorMessage(e, t)
  } finally {
    submitting.value = false
  }
}

function onSubmit() {
  if (!valid.value) return
  const body: PayerDocBody = {}
  if (props.fields.pinfl && pinfl.value.trim() !== '') body.pinfl = pinfl.value.trim()
  if (props.fields.passport && passport.value.trim() !== '') body.passport = passportUp.value
  void send(body)
}
const clear = (k: 'pinfl' | 'passport') => void send({ [k]: null })
</script>

<template>
  <BaseModal
    :open="open"
    :title="t('finance.payerDoc.title')"
    :description="contractNumber"
    size="sm"
    persistent
    @close="emit('close')"
  >
    <form class="space-y-3" autocomplete="off" @submit.prevent="onSubmit">
      <div v-if="fields.pinfl" class="space-y-1">
        <BaseInput
          v-model="pinfl"
          :label="t('finance.payerDoc.pinfl')"
          :hint="masked.pinfl ? t('finance.payerDoc.current', { v: masked.pinfl }) : undefined"
          :error="pinflErr"
          inputmode="numeric"
          maxlength="14"
          autocomplete="off"
          :disabled="submitting"
          data-testid="payerdoc-pinfl"
        />
        <button
          v-if="masked.pinfl"
          type="button"
          class="text-xs text-danger hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
          :disabled="submitting"
          data-testid="payerdoc-clear-pinfl"
          @click="clear('pinfl')"
        >
          {{ t('finance.payerDoc.clear') }}
        </button>
      </div>
      <div v-if="fields.passport" class="space-y-1">
        <BaseInput
          v-model="passport"
          :label="t('finance.payerDoc.passport')"
          :hint="
            masked.passport ? t('finance.payerDoc.current', { v: masked.passport }) : undefined
          "
          :error="passportErr"
          maxlength="9"
          autocapitalize="characters"
          autocomplete="off"
          class="uppercase"
          :disabled="submitting"
          data-testid="payerdoc-passport"
        />
        <button
          v-if="masked.passport"
          type="button"
          class="text-xs text-danger hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
          :disabled="submitting"
          data-testid="payerdoc-clear-passport"
          @click="clear('passport')"
        >
          {{ t('finance.payerDoc.clear') }}
        </button>
      </div>
      <p class="text-xs text-fg-muted">{{ t('finance.payerDoc.note') }}</p>
      <p
        v-if="serverError"
        class="whitespace-pre-line rounded-lg bg-danger-soft p-3 text-sm text-danger"
        role="alert"
        data-testid="payerdoc-error"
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
        data-testid="payerdoc-submit"
        @click="onSubmit"
      >
        {{ t('common.save') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
