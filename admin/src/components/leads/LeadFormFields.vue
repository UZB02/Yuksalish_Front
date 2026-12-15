<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import type { SelectOption } from '@/components/ui/BaseSelect.vue'
import type { NewLeadForm } from '@/composables/useNewLead'
import { LEAD_RELATIONS, LEAD_SOURCES } from '@/api/leads.api'

const props = defineProps<{
  form: NewLeadForm
  errors: Record<string, string>
  /** Mas'ul xodim variantlari ('' = mas'ulsiz) */
  ownerOptions: SelectOption[]
  yearOptions: SelectOption[]
  /** Telefon maydonidagi qo'shimcha izoh (masalan, takror tekshiruvi) */
  phoneHint?: string
  /** Manba maydoni yashiriladi (masalan, tadbirdagi "Kelib qoldi": manba doim ochiq eshik) */
  hideSource?: boolean
}>()

const { t } = useI18n()
/** Forma holati ota komponentdagi reaktiv obyekt (composable); to'g'ridan-to'g'ri tahrirlanadi */
const f = props.form

const relationOptions = computed<SelectOption[]>(() =>
  LEAD_RELATIONS.map((r) => ({ value: r, label: t(`leads.relation.${r}`) })),
)
const sourceOptions = computed<SelectOption[]>(() =>
  LEAD_SOURCES.map((s) => ({ value: s, label: t(`leads.sources.${s}`) })),
)
const gradeOptions = computed<SelectOption[]>(() => [
  { value: '', label: t('leads.form.gradeNone') },
  ...Array.from({ length: 12 }, (_, g) => ({
    value: String(g),
    label: g === 0 ? t('leads.gradePrep') : t('leads.grade', { n: g }),
  })),
])
const yearOpts = computed<SelectOption[]>(() => [
  { value: '', label: t('leads.form.yearNone') },
  ...props.yearOptions,
])
const err = (k: string) => (props.errors[k] ? t('leads.form.required') : undefined)
const serverErr = (k: string) => {
  const v = props.errors[k]
  return v && v !== 'required' ? v : v ? t('leads.form.required') : undefined
}
</script>

<template>
  <div class="space-y-4">
    <div class="grid grid-cols-[1fr_8rem] gap-3">
      <BaseInput
        v-model="f.contactName"
        :label="t('leads.form.parentName')"
        maxlength="100"
        autocomplete="off"
      />
      <BaseSelect
        v-model="f.relation"
        :label="t('leads.form.relation')"
        :options="relationOptions"
      />
    </div>
    <BaseInput
      v-model="f.phone"
      :label="t('leads.form.phone')"
      type="tel"
      inputmode="tel"
      placeholder="+998 90 123 45 67"
      required
      :error="serverErr('phone')"
      :hint="phoneHint"
      autocomplete="off"
      data-testid="lead-phone"
    />
    <slot name="after-phone" />
    <BaseInput
      v-model="f.childFullName"
      :label="t('leads.form.childName')"
      required
      maxlength="100"
      :error="serverErr('childFullName')"
      autocomplete="off"
      data-testid="lead-child"
    />
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <BaseInput
        v-model="f.birthDate"
        :label="t('leads.form.birthDate')"
        type="date"
        :error="err('birthDate')"
      />
      <BaseSelect
        v-model="f.targetGrade"
        :label="t('leads.form.targetGrade')"
        :options="gradeOptions"
      />
    </div>
    <BaseSelect
      v-model="f.targetAcademicYearId"
      :label="t('leads.form.targetYear')"
      :options="yearOpts"
    />
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <BaseSelect
        v-if="!hideSource"
        v-model="f.source"
        :label="t('leads.form.source')"
        :options="sourceOptions"
      />
      <BaseSelect v-model="f.ownerId" :label="t('leads.form.owner')" :options="ownerOptions" />
    </div>
    <BaseInput
      v-model="f.sourceDetail"
      :label="t('leads.form.sourceDetail')"
      :placeholder="t('leads.form.sourceDetailHint')"
      maxlength="200"
    />
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <BaseInput v-model="f.currentSchool" :label="t('leads.form.currentSchool')" maxlength="150" />
      <BaseInput v-model="f.direction" :label="t('leads.form.direction')" maxlength="100" />
    </div>
    <slot />
  </div>
</template>
