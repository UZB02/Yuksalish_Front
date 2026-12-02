<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { AbsenceNotifyMode, ParentsSettings } from '@/api/types'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import BaseSwitch from '@/components/ui/BaseSwitch.vue'
import {
  ABSENCE_MODES,
  DEFAULT_END_OF_DAY,
  DELAY_MAX,
  DELAY_MIN,
  PARENTS_KEYS,
  type ParentsFormErrors,
  type ParentsKey,
} from '@/utils/parentsSettings'
import { formatSetting } from '@/utils/settingsFormat'
import SettingRow from './SettingRow.vue'

const props = defineProps<{
  modelValue: ParentsSettings
  errors: ParentsFormErrors
  flags?: Record<ParentsKey, boolean>
  globalValues?: ParentsSettings
}>()
const emit = defineEmits<{
  'update:modelValue': [value: ParentsSettings]
  'toggle-flag': [key: ParentsKey, on: boolean]
}>()
const { t } = useI18n()

const enabled = (k: ParentsKey) => !props.flags || props.flags[k]
const flagOf = (k: ParentsKey) => (props.flags ? props.flags[k] : undefined)
const globalText = (k: ParentsKey) =>
  props.globalValues ? formatSetting(t, k, props.globalValues[k]) : ''

function set<K extends ParentsKey>(key: K, value: ParentsSettings[K]) {
  emit('update:modelValue', { ...props.modelValue, [key]: value })
}
const flag = (k: ParentsKey) => props.modelValue[k] as boolean

const modeOptions = computed(() =>
  ABSENCE_MODES.map((m) => ({ value: m, label: t(`settingsParents.options.absenceMode.${m}`) })),
)
const leaveOptions = computed(() =>
  (['close', 'keep'] as const).map((v) => ({
    value: v,
    label: t(`settings.options.afterLeave.${v}`),
  })),
)
const delay = computed(() => props.modelValue.absenceNotify.delayMinutes)
const endTime = computed(() => props.modelValue.absenceNotify.endOfDayTime ?? DEFAULT_END_OF_DAY)
function setEndTime(raw: string) {
  set('absenceNotify', { ...props.modelValue.absenceNotify, endOfDayTime: raw })
}
const modeHint = computed(() =>
  t(`settingsParents.modeHint.${props.modelValue.absenceNotify.mode}`),
)
function setMode(mode: string) {
  set('absenceNotify', { ...props.modelValue.absenceNotify, mode: mode as AbsenceNotifyMode })
}
function setDelay(raw: string) {
  set('absenceNotify', {
    ...props.modelValue.absenceNotify,
    delayMinutes: raw.trim() === '' ? NaN : Number(raw),
  })
}
</script>

<template>
  <div class="divide-y divide-border">
    <p
      v-if="!modelValue.enabled"
      class="py-3.5 text-sm text-fg-muted"
      data-testid="parents-disabled-note"
    >
      {{ t('settingsParents.disabledNote') }}
    </p>
    <SettingRow
      v-for="k in PARENTS_KEYS"
      :key="k"
      :label="t(`settingsParents.fields.${k}.label`)"
      :hint="t(`settingsParents.fields.${k}.hint`)"
      :flag="flagOf(k)"
      :global-text="globalText(k)"
      @toggle="emit('toggle-flag', k, $event)"
    >
      <BaseSelect
        v-if="k === 'afterLeave'"
        :model-value="modelValue.afterLeave"
        :options="leaveOptions"
        :disabled="!enabled(k)"
        :aria-label="t('settingsParents.fields.afterLeave.label')"
        data-testid="parents-afterLeave"
        @update:model-value="set('afterLeave', $event === 'keep' ? 'keep' : 'close')"
      />
      <div v-else-if="k === 'absenceNotify'" class="space-y-2">
        <BaseSelect
          :model-value="modelValue.absenceNotify.mode"
          :options="modeOptions"
          :disabled="!enabled(k)"
          :aria-label="t('settingsParents.fields.absenceNotify.label')"
          data-testid="parents-absence-mode"
          @update:model-value="setMode"
        />
        <BaseInput
          v-if="modelValue.absenceNotify.mode === 'delayed'"
          :model-value="Number.isNaN(delay) ? '' : delay"
          type="number"
          inputmode="numeric"
          :min="DELAY_MIN"
          :max="DELAY_MAX"
          :disabled="!enabled(k)"
          :label="t('settingsParents.delayMinutes')"
          :error="errors.absenceNotify"
          data-testid="parents-absence-delay"
          @update:model-value="setDelay"
        />
        <BaseInput
          v-if="modelValue.absenceNotify.mode === 'end_of_day'"
          :model-value="endTime"
          type="time"
          :disabled="!enabled(k)"
          :label="t('settingsParents.endOfDayTime')"
          :error="errors.absenceNotify"
          data-testid="parents-absence-endtime"
          @update:model-value="setEndTime"
        />
        <p class="text-xs text-fg-muted" data-testid="parents-absence-modehint">{{ modeHint }}</p>
        <p class="text-xs text-fg-muted" data-testid="parents-absence-rules">
          {{ t('settingsParents.absenceRules') }}
        </p>
      </div>
      <BaseSwitch
        v-else
        class="sm:justify-end"
        :model-value="flag(k)"
        :disabled="!enabled(k)"
        :label="flag(k) ? t('settings.yes') : t('settings.no')"
        :data-testid="`parents-switch-${k}`"
        @update:model-value="set(k, $event as never)"
      />
    </SettingRow>
  </div>
</template>
