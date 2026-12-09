<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { FinanceSettings, MidMonthMode } from '@/api/types'
import MoneyInput from '@/components/finance/MoneyInput.vue'
import BaseCheckbox from '@/components/ui/BaseCheckbox.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import BaseSwitch from '@/components/ui/BaseSwitch.vue'
import {
  CONTRACT_LIMITS,
  FINANCE_KEYS,
  FISCAL_MODES,
  MAX_SOM,
  MID_MONTH_MODES,
  MONTH_ORDER,
  ROUNDING_MODES,
  ROUNDING_STEPS,
  monthLabel,
  type FinanceFormErrors,
  type FinanceKey,
} from '@/utils/financeSettings'
import { formatSetting } from '@/utils/settingsFormat'
import SettingRow from './SettingRow.vue'

const props = defineProps<{
  modelValue: FinanceSettings
  errors: FinanceFormErrors
  /** Global qamrovda "enabled" yashiriladi (moliya faqat maktab bo'yicha yoqiladi) */
  scope?: 'global' | 'school'
  flags?: Record<FinanceKey, boolean>
  globalValues?: FinanceSettings
}>()
const emit = defineEmits<{
  'update:modelValue': [value: FinanceSettings]
  'toggle-flag': [key: FinanceKey, on: boolean]
}>()
const { t } = useI18n()

const keys = computed(() =>
  FINANCE_KEYS.filter((k) => !(k === 'enabled' && props.scope === 'global')),
)
const editable = (k: FinanceKey) => !props.flags || props.flags[k]
const flagOf = (k: FinanceKey) => (props.flags ? props.flags[k] : undefined)
const globalText = (k: FinanceKey) =>
  props.globalValues ? formatSetting(t, k, props.globalValues[k]) : ''

function set<K extends FinanceKey>(key: K, value: FinanceSettings[K]) {
  emit('update:modelValue', { ...props.modelValue, [key]: value })
}

const v = computed(() => props.modelValue)
const num = (raw: string) => (raw.trim() === '' ? NaN : Number(raw))
const shown = (n: number) => (Number.isNaN(n) ? '' : n)

function toggleMonth(m: number) {
  const cur = v.value.billableMonths
  set('billableMonths', cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m])
}

const stepOptions = ROUNDING_STEPS.map((s) => ({ value: String(s), label: String(s) }))
const roundModeOptions = computed(() =>
  ROUNDING_MODES.map((m) => ({ value: m, label: t(`settingsFinance.options.roundingMode.${m}`) })),
)
const midModeOptions = computed(() =>
  MID_MONTH_MODES.map((m) => ({ value: m, label: t(`settingsFinance.options.midMode.${m}`) })),
)
const fiscalModeOptions = computed(() =>
  FISCAL_MODES.map((m) => ({ value: m, label: t(`settingsFinance.options.fiscalMode.${m}`) })),
)
const setMid = (patch: Partial<FinanceSettings['midMonthRule']>) =>
  set('midMonthRule', { ...v.value.midMonthRule, ...patch })
const setReminders = (patch: Partial<FinanceSettings['reminders']>) =>
  set('reminders', { ...v.value.reminders, ...patch })
const setContractFields = (patch: Partial<FinanceSettings['contractFields']>) =>
  set('contractFields', { ...v.value.contractFields, ...patch })
const setContract = (patch: Partial<FinanceSettings['contract']>) =>
  set('contract', { ...v.value.contract, ...patch })
const setFiscal = (patch: Partial<FinanceSettings['fiscal']>) =>
  set('fiscal', { ...v.value.fiscal, ...patch })
</script>

<template>
  <div class="divide-y divide-border">
    <p
      v-if="scope === 'global'"
      class="py-3.5 text-sm text-fg-muted"
      data-testid="finance-global-note"
    >
      {{ t('settingsFinance.globalNote') }}
    </p>
    <SettingRow
      v-for="k in keys"
      :key="k"
      :label="t(`settingsFinance.fields.${k}.label`)"
      :hint="t(`settingsFinance.fields.${k}.hint`)"
      :flag="flagOf(k)"
      :global-text="globalText(k)"
      @toggle="emit('toggle-flag', k, $event)"
    >
      <div v-if="k === 'billableMonths'" class="space-y-2">
        <div
          role="group"
          :aria-label="t('settingsFinance.fields.billableMonths.label')"
          class="flex flex-wrap gap-1.5"
        >
          <button
            v-for="m in MONTH_ORDER"
            :key="m"
            type="button"
            :aria-pressed="v.billableMonths.includes(m)"
            :disabled="!editable(k)"
            :data-testid="`finance-month-${m}`"
            class="min-w-[3.25rem] rounded-full border px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600 disabled:cursor-not-allowed disabled:opacity-60"
            :class="
              v.billableMonths.includes(m)
                ? 'border-primary-600/30 bg-primary-50 text-primary-700'
                : 'border-border text-fg-muted hover:bg-surface-muted hover:text-fg'
            "
            @click="toggleMonth(m)"
          >
            {{ monthLabel(t, m) }}
          </button>
        </div>
        <p v-if="errors.billableMonths" class="text-xs text-danger" role="alert">
          {{ errors.billableMonths }}
        </p>
      </div>
      <BaseInput
        v-else-if="k === 'dueDay'"
        :model-value="shown(v.dueDay)"
        type="number"
        inputmode="numeric"
        min="1"
        max="28"
        :disabled="!editable(k)"
        :aria-label="t('settingsFinance.fields.dueDay.label')"
        :error="errors.dueDay"
        data-testid="finance-dueDay"
        @update:model-value="set('dueDay', num($event))"
      />
      <div v-else-if="k === 'rounding'" class="grid grid-cols-2 gap-2">
        <BaseSelect
          :model-value="String(v.rounding.step)"
          :options="stepOptions"
          :disabled="!editable(k)"
          :label="t('settingsFinance.roundingStep')"
          data-testid="finance-rounding-step"
          @update:model-value="
            set('rounding', {
              ...v.rounding,
              step: Number($event) as FinanceSettings['rounding']['step'],
            })
          "
        />
        <BaseSelect
          :model-value="v.rounding.mode"
          :options="roundModeOptions"
          :disabled="!editable(k)"
          :label="t('settingsFinance.roundingModeLabel')"
          data-testid="finance-rounding-mode"
          @update:model-value="
            set('rounding', { ...v.rounding, mode: $event as FinanceSettings['rounding']['mode'] })
          "
        />
      </div>
      <div v-else-if="k === 'midMonthRule'" class="space-y-2">
        <div class="grid grid-cols-2 gap-2">
          <BaseInput
            :model-value="shown(v.midMonthRule.arriveCutoffDay)"
            type="number"
            inputmode="numeric"
            min="1"
            max="31"
            :disabled="!editable(k)"
            :label="t('settingsFinance.arriveDay')"
            data-testid="finance-arrive-day"
            @update:model-value="setMid({ arriveCutoffDay: num($event) })"
          />
          <BaseSelect
            :model-value="v.midMonthRule.arriveMode"
            :options="midModeOptions"
            :disabled="!editable(k)"
            :label="t('settingsFinance.arriveMode')"
            data-testid="finance-arrive-mode"
            @update:model-value="setMid({ arriveMode: $event as MidMonthMode })"
          />
          <BaseInput
            :model-value="shown(v.midMonthRule.leaveCutoffDay)"
            type="number"
            inputmode="numeric"
            min="1"
            max="31"
            :disabled="!editable(k)"
            :label="t('settingsFinance.leaveDay')"
            data-testid="finance-leave-day"
            @update:model-value="setMid({ leaveCutoffDay: num($event) })"
          />
          <BaseSelect
            :model-value="v.midMonthRule.leaveMode"
            :options="midModeOptions"
            :disabled="!editable(k)"
            :label="t('settingsFinance.leaveMode')"
            data-testid="finance-leave-mode"
            @update:model-value="setMid({ leaveMode: $event as MidMonthMode })"
          />
        </div>
        <p v-if="errors.midMonthRule" class="text-xs text-danger" role="alert">
          {{ errors.midMonthRule }}
        </p>
      </div>
      <MoneyInput
        v-else-if="k === 'twoPersonThreshold'"
        :model-value="Number.isFinite(v.twoPersonThreshold) ? v.twoPersonThreshold : null"
        :min="0"
        :max="MAX_SOM"
        :disabled="!editable(k)"
        :aria-label="t('settingsFinance.fields.twoPersonThreshold.label')"
        :error="errors.twoPersonThreshold"
        @update:model-value="set('twoPersonThreshold', $event ?? NaN)"
      />
      <div v-else-if="k === 'fiscal'" class="space-y-2">
        <BaseSelect
          :model-value="v.fiscal.mode"
          :options="fiscalModeOptions"
          :disabled="!editable(k)"
          :aria-label="t('settingsFinance.fields.fiscal.label')"
          data-testid="finance-fiscal-mode"
          @update:model-value="setFiscal({ mode: $event as FinanceSettings['fiscal']['mode'] })"
        />
        <template v-if="v.fiscal.mode === 'local'">
          <BaseInput
            :model-value="v.fiscal.ikpu"
            :disabled="!editable(k)"
            :label="t('settingsFinance.ikpu')"
            maxlength="50"
            data-testid="finance-fiscal-ikpu"
            @update:model-value="setFiscal({ ikpu: $event })"
          />
          <BaseInput
            :model-value="v.fiscal.packageCode"
            :disabled="!editable(k)"
            :label="t('settingsFinance.packageCode')"
            maxlength="50"
            data-testid="finance-fiscal-package"
            @update:model-value="setFiscal({ packageCode: $event })"
          />
          <div class="grid grid-cols-2 gap-2">
            <BaseInput
              :model-value="shown(v.fiscal.vatPercent)"
              type="number"
              inputmode="numeric"
              min="0"
              max="100"
              :disabled="!editable(k)"
              :label="t('settingsFinance.vat')"
              data-testid="finance-fiscal-vat"
              @update:model-value="setFiscal({ vatPercent: num($event) })"
            />
            <BaseInput
              :model-value="v.fiscal.tin"
              :disabled="!editable(k)"
              :label="t('settingsFinance.tin')"
              maxlength="20"
              data-testid="finance-fiscal-tin"
              @update:model-value="setFiscal({ tin: $event })"
            />
          </div>
        </template>
        <p v-if="errors.fiscal" class="text-xs text-danger" role="alert">{{ errors.fiscal }}</p>
      </div>
      <div v-else-if="k === 'reminders'" class="space-y-2">
        <BaseSwitch
          :model-value="v.reminders.enabled"
          :disabled="!editable(k)"
          :label="t('settingsFinance.remindersEnabled')"
          data-testid="finance-reminders-enabled"
          @update:model-value="setReminders({ enabled: $event })"
        />
        <template v-if="v.reminders.enabled">
          <div class="grid grid-cols-2 gap-2">
            <BaseInput
              :model-value="shown(v.reminders.beforeDays)"
              type="number"
              inputmode="numeric"
              min="1"
              max="10"
              :disabled="!editable(k)"
              :label="t('settingsFinance.beforeDays')"
              data-testid="finance-reminders-before"
              @update:model-value="setReminders({ beforeDays: num($event) })"
            />
            <BaseInput
              :model-value="v.reminders.sendTime"
              type="time"
              :disabled="!editable(k)"
              :label="t('settingsFinance.sendTime')"
              data-testid="finance-reminders-time"
              @update:model-value="setReminders({ sendTime: $event })"
            />
          </div>
          <BaseSwitch
            :model-value="v.reminders.afterDue"
            :disabled="!editable(k)"
            :label="t('settingsFinance.afterDue')"
            data-testid="finance-reminders-after"
            @update:model-value="setReminders({ afterDue: $event })"
          />
          <BaseSwitch
            :model-value="v.reminders.paymentNotify"
            :disabled="!editable(k)"
            :label="t('settingsFinance.paymentNotify')"
            data-testid="finance-reminders-payment"
            @update:model-value="setReminders({ paymentNotify: $event })"
          />
        </template>
        <p v-if="errors.reminders" class="text-xs text-danger" role="alert">
          {{ errors.reminders }}
        </p>
      </div>
      <div
        v-else-if="k === 'contractFields'"
        role="group"
        :aria-label="t('settingsFinance.fields.contractFields.label')"
        class="space-y-2"
      >
        <BaseCheckbox
          :model-value="v.contractFields.pinfl"
          :disabled="!editable(k)"
          label="PINFL"
          data-testid="finance-cf-pinfl"
          @update:model-value="setContractFields({ pinfl: $event })"
        />
        <BaseCheckbox
          :model-value="v.contractFields.passport"
          :disabled="!editable(k)"
          :label="t('settingsFinance.passport')"
          data-testid="finance-cf-passport"
          @update:model-value="setContractFields({ passport: $event })"
        />
      </div>
      <div v-else-if="k === 'contract'" class="space-y-2">
        <label class="block text-sm font-medium text-fg" :for="`finance-contract-terms`">
          {{ t('settingsFinance.termsText') }}
        </label>
        <textarea
          id="finance-contract-terms"
          :value="v.contract.termsText"
          :disabled="!editable(k)"
          rows="6"
          :maxlength="CONTRACT_LIMITS.termsText"
          class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-fg transition-colors focus:border-primary-500 disabled:cursor-not-allowed disabled:bg-surface-muted disabled:opacity-70"
          data-testid="finance-contract-terms"
          @input="setContract({ termsText: ($event.target as HTMLTextAreaElement).value })"
        />
        <p class="text-xs text-fg-muted">
          {{ v.contract.termsText.length }} / {{ CONTRACT_LIMITS.termsText }}
        </p>
        <BaseInput
          :model-value="v.contract.bankName"
          :disabled="!editable(k)"
          :label="t('settingsFinance.bankName')"
          :maxlength="CONTRACT_LIMITS.bankName"
          data-testid="finance-contract-bank"
          @update:model-value="setContract({ bankName: $event })"
        />
        <div class="grid grid-cols-2 gap-2">
          <BaseInput
            :model-value="v.contract.account"
            :disabled="!editable(k)"
            :label="t('settingsFinance.account')"
            :maxlength="CONTRACT_LIMITS.account"
            inputmode="numeric"
            data-testid="finance-contract-account"
            @update:model-value="setContract({ account: $event })"
          />
          <BaseInput
            :model-value="v.contract.mfo"
            :disabled="!editable(k)"
            :label="t('settingsFinance.mfo')"
            :maxlength="CONTRACT_LIMITS.mfo"
            data-testid="finance-contract-mfo"
            @update:model-value="setContract({ mfo: $event })"
          />
        </div>
        <BaseInput
          :model-value="v.contract.directorName"
          :disabled="!editable(k)"
          :label="t('settingsFinance.directorName')"
          :maxlength="CONTRACT_LIMITS.directorName"
          data-testid="finance-contract-director"
          @update:model-value="setContract({ directorName: $event })"
        />
        <BaseInput
          :model-value="v.contract.tin"
          :disabled="!editable(k)"
          :label="t('settingsFinance.tin')"
          :hint="t('settingsFinance.contractTinHint')"
          :maxlength="CONTRACT_LIMITS.tin"
          data-testid="finance-contract-tin"
          @update:model-value="setContract({ tin: $event })"
        />
        <p v-if="errors.contract" class="text-xs text-danger" role="alert">
          {{ errors.contract }}
        </p>
      </div>
      <BaseSwitch
        v-else
        class="sm:justify-end"
        :model-value="v[k] as boolean"
        :disabled="!editable(k)"
        :label="v[k] ? t('settings.yes') : t('settings.no')"
        :data-testid="`finance-switch-${k}`"
        @update:model-value="set(k, $event as never)"
      />
    </SettingRow>
  </div>
</template>
