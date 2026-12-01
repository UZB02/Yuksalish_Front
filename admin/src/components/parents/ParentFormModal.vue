<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { isApiError } from '@/api/errors'
import { parentsApi } from '@/api/parents.api'
import type { ParentLinkItem, ParentRelation } from '@/api/types'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import { useToast } from '@/composables/useToast'
import { applyServerErrors, detailedErrorMessage } from '@/utils/errors'
import { formatPhone, isPhoneLike, PARENT_RELATIONS } from '@/utils/parents'

const props = defineProps<{
  open: boolean
  studentId: string
  studentName: string
  /** Berilsa: faqat kimligi (relation) o'zgartiriladi; berilmasa yangi ota-ona qo'shiladi */
  link?: ParentLinkItem | null
}>()
const emit = defineEmits<{ close: []; saved: [] }>()

const { t } = useI18n()
const toast = useToast()
const isEdit = computed(() => !!props.link)

const phone = ref('')
const fullName = ref('')
const relation = ref<ParentRelation>('father')
const errors = ref<{ phone?: string; fullName?: string }>({})
const submitting = ref(false)

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return
    phone.value = props.link?.parent ? formatPhone(props.link.parent.phone) : ''
    fullName.value = props.link?.parent?.fullName ?? ''
    relation.value = props.link?.relation ?? 'father'
    errors.value = {}
  },
  { immediate: true },
)

const relationOptions = computed(() =>
  PARENT_RELATIONS.map((r) => ({ value: r, label: t(`parents.relations.${r}`) })),
)

function validate(): boolean {
  const e: { phone?: string; fullName?: string } = {}
  if (!isEdit.value) {
    if (!isPhoneLike(phone.value)) e.phone = t('parents.form.phoneInvalid')
    if (fullName.value.trim().length < 2) e.fullName = t('parents.form.fullNameRequired')
  }
  errors.value = e
  return Object.keys(e).length === 0
}

async function submit() {
  if (!validate()) return
  submitting.value = true
  try {
    if (props.link) {
      await parentsApi.updateLink(props.link.id, { relation: relation.value })
      toast.success(t('parents.toasts.updated'))
    } else {
      await parentsApi.add(props.studentId, {
        phone: phone.value.trim(),
        fullName: fullName.value.trim(),
        relation: relation.value,
      })
      toast.success(t('parents.toasts.added'))
    }
    emit('saved')
    emit('close')
  } catch (e) {
    const known = ['phone', 'fullName']
    const mapped = applyServerErrors(e, (m) => (errors.value = m), known)
    if (!mapped || !isApiError(e)) toast.error(detailedErrorMessage(e, t))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <BaseModal
    :open="open"
    :title="isEdit ? t('parents.form.editTitle') : t('parents.form.addTitle')"
    :description="studentName"
    persistent
    @close="emit('close')"
  >
    <form id="parent-form" class="space-y-4" novalidate @submit.prevent="submit">
      <template v-if="!isEdit">
        <BaseInput
          v-model="phone"
          type="tel"
          inputmode="tel"
          autocomplete="off"
          :label="t('parents.form.phone')"
          :hint="t('parents.form.phoneHint')"
          :error="errors.phone"
          required
          data-testid="parent-phone"
        />
        <BaseInput
          v-model="fullName"
          autocomplete="off"
          :label="t('parents.form.fullName')"
          :error="errors.fullName"
          required
          data-testid="parent-name"
        />
      </template>
      <p v-else class="rounded-lg bg-surface-muted px-3 py-2 text-sm text-fg">
        <span class="font-medium">{{ link?.parent?.fullName }}</span>
        <span class="text-fg-muted"> · {{ formatPhone(link?.parent?.phone) }}</span>
      </p>
      <BaseSelect
        v-model="relation"
        :label="t('parents.form.relation')"
        :options="relationOptions"
        data-testid="parent-relation"
      />
    </form>
    <template #footer>
      <BaseButton variant="secondary" @click="emit('close')">{{ t('common.cancel') }}</BaseButton>
      <BaseButton
        type="submit"
        form="parent-form"
        :loading="submitting"
        data-testid="parent-submit"
      >
        {{ isEdit ? t('parents.form.save') : t('parents.form.add') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
