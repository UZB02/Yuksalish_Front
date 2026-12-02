<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { TriangleAlert } from 'lucide-vue-next'
import { isApiError } from '@/api/errors'
import { parentsApi } from '@/api/parents.api'
import type { ParentLinkParent } from '@/api/types'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { useToast } from '@/composables/useToast'
import { applyServerErrors, errorMessage } from '@/utils/errors'
import { formatPhone, maskPhoneInput, toE164Phone } from '@/utils/parents'

const props = defineProps<{ open: boolean; parent: ParentLinkParent | null }>()
const emit = defineEmits<{ close: []; done: [] }>()

const { t } = useI18n()
const toast = useToast()

const phone = ref('')
const phoneConfirm = ref('')
const currentPassword = ref('')
const errors = ref<{ phone?: string; phoneConfirm?: string; currentPassword?: string }>({})
const submitting = ref(false)

watch(
  () => props.open,
  (o) => {
    if (!o) return
    phone.value = ''
    phoneConfirm.value = ''
    currentPassword.value = ''
    errors.value = {}
  },
)
watch(phone, (v) => {
  const m = maskPhoneInput(v)
  if (m !== v) phone.value = m
})
watch(phoneConfirm, (v) => {
  const m = maskPhoneInput(v)
  if (m !== v) phoneConfirm.value = m
})

function validate(): { phone: string; phoneConfirm: string } | null {
  const e: typeof errors.value = {}
  const a = toE164Phone(phone.value)
  const b = toE164Phone(phoneConfirm.value)
  if (!a) e.phone = t('parents.form.phoneInvalid')
  if (!b) e.phoneConfirm = t('parents.form.phoneInvalid')
  else if (a && a !== b) e.phoneConfirm = t('parents.phoneChange.mismatch')
  if (!currentPassword.value) e.currentPassword = t('validation.required')
  errors.value = e
  return a && b && !Object.keys(e).length ? { phone: a, phoneConfirm: b } : null
}

async function submit() {
  const nums = validate()
  if (!nums || !props.parent) return
  submitting.value = true
  try {
    await parentsApi.changePhone(props.parent.id, {
      ...nums,
      currentPassword: currentPassword.value,
    })
    toast.success(t('parents.phoneChange.done'))
    emit('done')
    emit('close')
  } catch (e) {
    if (isApiError(e) && e.status === 409) {
      errors.value = { phone: t('parents.phoneChange.taken') }
    } else if (isApiError(e) && e.status === 429) {
      toast.error(t('parents.phoneChange.rateLimited'))
    } else if (
      !applyServerErrors(e, (m) => (errors.value = m), ['phone', 'phoneConfirm', 'currentPassword'])
    ) {
      toast.error(errorMessage(e, t))
    }
  } finally {
    submitting.value = false
    currentPassword.value = ''
  }
}
</script>

<template>
  <BaseModal
    :open="open"
    :title="t('parents.phoneChange.title')"
    :description="parent ? `${parent.fullName} · ${formatPhone(parent.phone)}` : undefined"
    persistent
    @close="emit('close')"
  >
    <form id="parent-phone-form" class="space-y-4" novalidate @submit.prevent="submit">
      <div
        class="flex gap-2 rounded-lg border border-warning/30 bg-warning-soft p-3 text-sm text-warning"
        role="alert"
        data-testid="phone-change-warning"
      >
        <TriangleAlert class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p>{{ t('parents.phoneChange.warning') }}</p>
      </div>
      <BaseInput
        v-model="phone"
        type="tel"
        inputmode="tel"
        autocomplete="off"
        placeholder="+998 90 123 45 67"
        :label="t('parents.phoneChange.newPhone')"
        :error="errors.phone"
        required
        data-testid="phone-change-phone"
      />
      <BaseInput
        v-model="phoneConfirm"
        type="tel"
        inputmode="tel"
        autocomplete="off"
        placeholder="+998 90 123 45 67"
        :label="t('parents.phoneChange.confirmPhone')"
        :error="errors.phoneConfirm"
        required
        data-testid="phone-change-confirm"
      />
      <BaseInput
        v-model="currentPassword"
        type="password"
        autocomplete="current-password"
        :label="t('superadmins.currentPassword')"
        :hint="t('superadmins.currentPasswordHint')"
        :error="errors.currentPassword"
        required
        data-testid="phone-change-password"
      />
    </form>
    <template #footer>
      <BaseButton variant="secondary" @click="emit('close')">{{ t('common.cancel') }}</BaseButton>
      <BaseButton
        type="submit"
        form="parent-phone-form"
        variant="danger"
        :loading="submitting"
        data-testid="phone-change-submit"
      >
        {{ t('parents.phoneChange.submit') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
