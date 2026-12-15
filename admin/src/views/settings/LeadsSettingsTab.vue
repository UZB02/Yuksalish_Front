<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { LeadsSettings } from '@/api/types'
import { leadsApi } from '@/api/leads.api'
import { useConfirm } from '@/composables/useConfirm'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import { useLeadsSettingsStore } from '@/stores/leadsSettings'
import {
  DEFAULT_LEADS_FORM,
  LEADS_KEYS,
  LEADS_OWN_KEYS,
  formatLeadsValue,
  validateLeadsSettings,
  type LeadsKey,
} from '@/utils/leadsSettings'
import { applyChanges } from '@/utils/scopeSettings'
import { errorMessage } from '@/utils/errors'
import LeadsFields from './LeadsFields.vue'
import LeadsPurgePreview from './LeadsPurgePreview.vue'
import SettingsScopeEditor from './SettingsScopeEditor.vue'

const { t } = useI18n()
const { confirm } = useConfirm()
const toast = useToast()
const auth = useAuthStore()
const leadsStore = useLeadsSettingsStore()
// Superadmin: global + maktab (enabled ham); maktab admini (leads.manage): faqat o'z maktabi, enabled dan tashqari
const ownSchool = computed(() => !auth.isSuperadmin)
const keys = computed<readonly LeadsKey[]>(() => (ownSchool.value ? LEADS_OWN_KEYS : LEADS_KEYS))
// Saqlangach yangi elementlar kalitlari qulflanadi
const savedTick = ref(0)
function onSaved() {
  savedTick.value++
  void leadsStore.refresh()
}

/** Tanlangan maktab (preview komponenti xabar beradi): yoqish tasdig'ida son shu maktab uchun olinadi */
const previewSchool = ref<string | undefined>(undefined)

/**
 * Avtomatik tozalashni yoqish: qaytarib bo'lmaydi, shuning uchun umumiy tasdiqdan oldin alohida
 * oyna (saqlangan muddatlar bo'yicha hozirgi sonlar bilan). Muddatlar shu saqlashda o'zgargan bo'lsa,
 * son aniq bo'lmaydi: avval muddatlar saqlanadi. O'chirish va boshqa o'zgarishlar to'silmaydi.
 */
async function guard(before: LeadsSettings, after: LeadsSettings, scope: 'global' | 'school') {
  if (scope !== 'school' || before.purgeEnabled || !after.purgeEnabled) return true
  if (
    before.retentionDays !== after.retentionDays ||
    before.wonRetentionDays !== after.wonRetentionDays ||
    before.staleDays !== after.staleDays
  ) {
    toast.error(t('settingsLeads.purge.saveDaysFirst'))
    return false
  }
  let p
  try {
    p = await leadsApi.purgePreview(previewSchool.value)
  } catch (e) {
    toast.error(errorMessage(e, t))
    return false
  }
  return confirm({
    title: t('settingsLeads.purge.enableTitle'),
    message: t('settingsLeads.purge.enableText', {
      total: p.total,
      lost: p.lost,
      won: p.won,
      stale: p.stale,
      retention: p.retentionDays,
      wonDays: p.wonRetentionDays,
      staleDays: p.staleDays,
    }),
    confirmText: t('settingsLeads.purge.enableConfirm'),
    variant: 'danger',
  })
}
</script>

<template>
  <SettingsScopeEditor
    kind="leads"
    :keys="keys"
    :defaults="DEFAULT_LEADS_FORM"
    :own-school="ownSchool"
    :global-only-keys="ownSchool ? ['enabled'] : []"
    label-prefix="settingsLeads.fields"
    :validate="(v: LeadsSettings) => validateLeadsSettings(v, t)"
    :guard="guard"
    :format="(k: keyof LeadsSettings, v: LeadsSettings) => formatLeadsValue(t, k, v[k])"
    @saved="onSaved"
  >
    <template #fields="{ scope, values, errors, flags, globalValues, set, toggleFlag }">
      <LeadsFields
        :scope="scope"
        :model-value="values"
        :errors="errors"
        :flags="flags"
        :global-values="globalValues"
        :own-school="ownSchool"
        :saved-tick="savedTick"
        @update:model-value="applyChanges(values, $event, keys, set)"
        @toggle-flag="toggleFlag"
      />
    </template>
    <template #preview="{ scope, schoolId }">
      <LeadsPurgePreview
        v-if="scope === 'school'"
        :school-id="ownSchool ? undefined : schoolId"
        :refresh-key="savedTick"
        @school="previewSchool = $event"
      />
    </template>
  </SettingsScopeEditor>
</template>
