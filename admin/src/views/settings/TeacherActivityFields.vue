<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { TeacherActivitySettings } from '@/api/types'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseSwitch from '@/components/ui/BaseSwitch.vue'
import {
  TEACHER_ACTIVITY_KEYS,
  WARN_MODES,
  WEEKDAYS,
  formatTeacherActivityValue,
  type TeacherActivityFormErrors,
  type TeacherActivityKey,
} from '@/utils/teacherActivityForm'
import SettingRow from './SettingRow.vue'

const props = defineProps<{
  modelValue: TeacherActivitySettings
  errors: TeacherActivityFormErrors
  flags?: Record<TeacherActivityKey, boolean>
  globalValues?: TeacherActivitySettings
}>()
const emit = defineEmits<{
  'update:modelValue': [value: TeacherActivitySettings]
  'toggle-flag': [key: TeacherActivityKey, on: boolean]
}>()
const { t } = useI18n()

const enabled = (k: TeacherActivityKey) => !props.flags || props.flags[k]
const flagOf = (k: TeacherActivityKey) => (props.flags ? props.flags[k] : undefined)
const globalText = (k: TeacherActivityKey) =>
  props.globalValues ? formatTeacherActivityValue(t, k, props.globalValues) : ''

function set<K extends TeacherActivityKey>(key: K, value: TeacherActivitySettings[K]) {
  emit('update:modelValue', { ...props.modelValue, [key]: value })
}
const num = (raw: string) => (raw.trim() === '' ? NaN : Number(raw))
const shown = (n: number) => (Number.isNaN(n) ? '' : n)

const NUMBER_KEYS = [
  'minGradedPct',
  'minAttendancePct',
  'maxAvgLateDays',
  'minPlannedLessons',
  'consecutiveWeeksToEscalate',
] as const
const SWITCH_KEYS = ['enabled', 'notifyTeacher', 'notifyAdmins'] as const
const isNumber = (k: TeacherActivityKey): k is (typeof NUMBER_KEYS)[number] =>
  (NUMBER_KEYS as readonly string[]).includes(k)
const isSwitch = (k: TeacherActivityKey): k is (typeof SWITCH_KEYS)[number] =>
  (SWITCH_KEYS as readonly string[]).includes(k)

const weekdayOptions = computed(() =>
  WEEKDAYS.map((d) => ({ value: d, label: t(`settingsTelegram.weekdaysFull.${d}`) })),
)
</script>

<template>
  <div class="divide-y divide-border">
    <SettingRow
      v-for="k in TEACHER_ACTIVITY_KEYS"
      :key="k"
      :label="t(`settingsTeacherActivity.fields.${k}.label`)"
      :hint="t(`settingsTeacherActivity.fields.${k}.hint`)"
      :flag="flagOf(k)"
      :global-text="globalText(k)"
      @toggle="emit('toggle-flag', k, $event)"
    >
      <div v-if="isSwitch(k)">
        <BaseSwitch
          class="sm:justify-end"
          :model-value="modelValue[k]"
          :disabled="!enabled(k)"
          :label="modelValue[k] ? t('settings.yes') : t('settings.no')"
          :aria-label="t(`settingsTeacherActivity.fields.${k}.label`)"
          :data-testid="`ta-${k}`"
          @update:model-value="set(k, $event)"
        />
        <p
          v-if="k === 'enabled'"
          class="mt-2 rounded-lg bg-warning-soft px-3 py-2 text-xs text-fg"
          data-testid="ta-enable-note"
        >
          {{ t('settingsTeacherActivity.enableNote') }}
        </p>
      </div>

      <div v-else-if="k === 'warnMode'">
        <div
          role="radiogroup"
          :aria-label="t('settingsTeacherActivity.fields.warnMode.label')"
          class="flex flex-wrap gap-1.5"
        >
          <button
            v-for="m in WARN_MODES"
            :key="m"
            type="button"
            role="radio"
            :aria-checked="modelValue.warnMode === m"
            :disabled="!enabled(k)"
            class="rounded-lg border px-3 py-1.5 text-sm transition-colors disabled:opacity-60"
            :class="
              modelValue.warnMode === m
                ? 'border-primary-600 bg-primary-50 text-primary-700'
                : 'border-border text-fg-muted hover:bg-surface-muted'
            "
            :data-testid="`ta-warn-${m}`"
            @click="set('warnMode', m)"
          >
            {{ t(`settingsTeacherActivity.options.warnMode.${m}`) }}
          </button>
        </div>
        <p class="mt-2 text-xs text-fg-muted" data-testid="ta-warn-help">
          {{ t(`settingsTeacherActivity.warnHelp.${modelValue.warnMode}`) }}
        </p>
      </div>

      <div v-else-if="k === 'evaluateWeekday'">
        <select
          :value="modelValue.evaluateWeekday"
          :disabled="!enabled(k)"
          :aria-label="t('settingsTeacherActivity.fields.evaluateWeekday.label')"
          class="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-fg disabled:opacity-60"
          data-testid="ta-evaluateWeekday"
          @change="set('evaluateWeekday', Number(($event.target as HTMLSelectElement).value))"
        >
          <option v-for="o in weekdayOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
        </select>
      </div>

      <BaseInput
        v-else-if="k === 'evaluateTime'"
        :model-value="modelValue.evaluateTime"
        type="time"
        :disabled="!enabled(k)"
        :aria-label="t('settingsTeacherActivity.fields.evaluateTime.label')"
        :error="errors.evaluateTime"
        data-testid="ta-evaluateTime"
        @update:model-value="set('evaluateTime', $event)"
      />

      <BaseInput
        v-else-if="isNumber(k)"
        :model-value="shown(modelValue[k])"
        type="number"
        inputmode="decimal"
        :disabled="!enabled(k)"
        :aria-label="t(`settingsTeacherActivity.fields.${k}.label`)"
        :error="errors[k]"
        :data-testid="`ta-${k}`"
        @update:model-value="set(k, num($event))"
      />
      <p
        v-if="errors[k] && (isSwitch(k) || k === 'warnMode')"
        class="mt-1 text-xs text-danger"
        role="alert"
      >
        {{ errors[k] }}
      </p>
    </SettingRow>
  </div>
</template>
