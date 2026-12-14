<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { TeacherActivitySettings } from '@/api/types'
import { useConfirm } from '@/composables/useConfirm'
import { applyChanges } from '@/utils/scopeSettings'
import {
  DEFAULT_TEACHER_ACTIVITY_FORM,
  TEACHER_ACTIVITY_KEYS,
  formatTeacherActivityValue,
  validateTeacherActivitySettings,
  type TeacherActivityKey,
} from '@/utils/teacherActivityForm'
import SettingsScopeEditor from './SettingsScopeEditor.vue'
import TeacherActivityFields from './TeacherActivityFields.vue'

const { t } = useI18n()
const { confirm } = useConfirm()

/**
 * Faqat superadmin (tab ham faqat unga ko'rinadi; server ham faqat superadminga yozishga ruxsat beradi).
 * Bo'limni yoqishda tasdiq: `auto` rejimda ogohlantirishlar tasdiqsiz yuboriladi, shuning uchun
 * avval `approve` da yoqish tavsiya etiladi.
 */
async function guard(before: TeacherActivitySettings, after: TeacherActivitySettings) {
  const turningOn = after.enabled && !before.enabled
  const toAuto = after.enabled && after.warnMode === 'auto' && before.warnMode !== 'auto'
  if (!turningOn && !toAuto) return true
  return confirm({
    title: t(
      toAuto ? 'settingsTeacherActivity.auto.title' : 'settingsTeacherActivity.enable.title',
    ),
    message: t(
      toAuto ? 'settingsTeacherActivity.auto.text' : 'settingsTeacherActivity.enable.text',
    ),
    confirmText: t(
      toAuto ? 'settingsTeacherActivity.auto.confirm' : 'settingsTeacherActivity.enable.confirm',
    ),
    variant: toAuto ? 'danger' : 'primary',
  })
}
</script>

<template>
  <SettingsScopeEditor
    kind="teacherActivity"
    :keys="TEACHER_ACTIVITY_KEYS"
    :defaults="DEFAULT_TEACHER_ACTIVITY_FORM"
    label-prefix="settingsTeacherActivity.fields"
    :validate="(v: TeacherActivitySettings) => validateTeacherActivitySettings(v, t)"
    :format="
      (k: TeacherActivityKey, v: TeacherActivitySettings) => formatTeacherActivityValue(t, k, v)
    "
    :guard="guard"
  >
    <template #fields="{ values, errors, flags, globalValues, set, toggleFlag }">
      <TeacherActivityFields
        :model-value="values"
        :errors="errors"
        :flags="flags"
        :global-values="globalValues"
        @update:model-value="applyChanges(values, $event, TEACHER_ACTIVITY_KEYS, set)"
        @toggle-flag="toggleFlag"
      />
    </template>
  </SettingsScopeEditor>
</template>
