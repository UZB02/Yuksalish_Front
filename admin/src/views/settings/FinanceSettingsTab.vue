<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { FinanceSettings } from '@/api/types'
import { useConfirm } from '@/composables/useConfirm'
import { useToast } from '@/composables/useToast'
import { useFinanceSettingsStore } from '@/stores/financeSettings'
import {
  DEFAULT_FINANCE_FORM,
  FINANCE_KEYS,
  enableBlocker,
  financeWarnings,
  validateFinanceSettings,
  type FinanceKey,
} from '@/utils/financeSettings'
import { applyChanges } from '@/utils/scopeSettings'
import { formatSetting } from '@/utils/settingsFormat'
import FinanceFields from './FinanceFields.vue'
import SettingsScopeEditor from './SettingsScopeEditor.vue'

const { t } = useI18n()
const { confirm } = useConfirm()
const toast = useToast()
const finance = useFinanceSettingsStore()

/**
 * Moliyani yoqish/o'chirish alohida tasdiq oynasi bilan (saqlash tugmasi bosilganda, umumiy
 * tasdiqdan oldin). Yoqishda amaldagi qoidalar ko'rsatiladi; oylar/muddat noto'g'ri bo'lsa bloklanadi.
 */
async function guard(before: FinanceSettings, after: FinanceSettings, scope: 'global' | 'school') {
  if (scope !== 'school' || before.enabled === after.enabled) return true
  if (after.enabled) {
    const blocker = enableBlocker(after, t)
    if (blocker) {
      toast.error(blocker)
      return false
    }
    const lines = (['billableMonths', 'dueDay', 'rounding', 'midMonthRule'] as const).map(
      (k) => `${t(`settingsFinance.fields.${k}.label`)}: ${formatSetting(t, k, after[k])}`,
    )
    return confirm({
      title: t('settingsFinance.enable.title'),
      message: `${t('settingsFinance.enable.text')}\n\n${lines.join('\n')}`,
      confirmText: t('settingsFinance.enable.confirm'),
      variant: 'danger',
    })
  }
  return confirm({
    title: t('settingsFinance.disable.title'),
    message: t('settingsFinance.disable.text'),
    confirmText: t('settingsFinance.disable.confirm'),
    variant: 'danger',
  })
}
</script>

<template>
  <!-- Faqat superadmin: umumiy qiymatlar; yoqish faqat maktab bo'yicha -->
  <SettingsScopeEditor
    kind="finance"
    :keys="FINANCE_KEYS"
    :defaults="DEFAULT_FINANCE_FORM"
    label-prefix="settingsFinance.fields"
    :validate="(v: FinanceSettings) => validateFinanceSettings(v, t)"
    :format="(k: FinanceKey, v: FinanceSettings) => formatSetting(t, k, v[k])"
    :warnings="(b: FinanceSettings, a: FinanceSettings) => financeWarnings(b, a, t)"
    :guard="guard"
    @saved="finance.refresh()"
  >
    <template #fields="{ scope, values, errors, flags, globalValues, set, toggleFlag }">
      <FinanceFields
        :scope="scope"
        :model-value="values"
        :errors="errors"
        :flags="flags"
        :global-values="globalValues"
        @update:model-value="applyChanges(values, $event, FINANCE_KEYS, set)"
        @toggle-flag="toggleFlag"
      />
    </template>
  </SettingsScopeEditor>
</template>
