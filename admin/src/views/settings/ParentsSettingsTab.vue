<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { ParentsSettings } from '@/api/types'
import { useHomeworkFlagStore } from '@/stores/homeworkFlag'
import {
  DEFAULT_PARENTS_FORM,
  PARENTS_KEYS,
  validateParentsSettings,
  type ParentsKey,
} from '@/utils/parentsSettings'
import { applyChanges } from '@/utils/scopeSettings'
import { formatSetting } from '@/utils/settingsFormat'
import ParentsFields from './ParentsFields.vue'
import SettingsScopeEditor from './SettingsScopeEditor.vue'

const { t } = useI18n()
const homeworkFlag = useHomeworkFlagStore()
</script>

<template>
  <!-- Faqat superadmin: umumiy qiymatlar va maktab bo'yicha alohida qiymatlar (yoqish ham maktab bo'yicha) -->
  <SettingsScopeEditor
    kind="parents"
    :keys="PARENTS_KEYS"
    :defaults="DEFAULT_PARENTS_FORM"
    label-prefix="settingsParents.fields"
    :validate="(v: ParentsSettings) => validateParentsSettings(v, t)"
    :format="(k: ParentsKey, v: ParentsSettings) => formatSetting(t, k, v[k])"
    @saved="homeworkFlag.refresh()"
  >
    <template #fields="{ values, errors, flags, globalValues, set, toggleFlag }">
      <ParentsFields
        :model-value="values"
        :errors="errors"
        :flags="flags"
        :global-values="globalValues"
        @update:model-value="applyChanges(values, $event, PARENTS_KEYS, set)"
        @toggle-flag="toggleFlag"
      />
    </template>
  </SettingsScopeEditor>
</template>
