<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { LeadsSettings } from '@/api/types'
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
import LeadsFields from './LeadsFields.vue'
import SettingsScopeEditor from './SettingsScopeEditor.vue'

const { t } = useI18n()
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
    :format="(k: keyof LeadsSettings, v: LeadsSettings) => formatLeadsValue(t, k, v[k])"
    @saved="onSaved"
  >
    <template #fields="{ values, errors, flags, globalValues, set, toggleFlag }">
      <LeadsFields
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
  </SettingsScopeEditor>
</template>
