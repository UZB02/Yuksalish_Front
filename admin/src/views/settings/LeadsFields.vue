<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { LeadsSettings } from '@/api/types'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import BaseSwitch from '@/components/ui/BaseSwitch.vue'
import {
  LEADS_KEYS,
  LEADS_LIMITS,
  LEADS_OWN_KEYS,
  formatLeadsValue,
  type LeadsFormErrors,
  type LeadsKey,
} from '@/utils/leadsSettings'
import LeadsListEditor from './LeadsListEditor.vue'
import LeadsTemplatesEditor from './LeadsTemplatesEditor.vue'
import SettingRow from './SettingRow.vue'

const props = defineProps<{
  modelValue: LeadsSettings
  errors: LeadsFormErrors
  flags?: Record<LeadsKey, boolean>
  globalValues?: LeadsSettings
  /** Maktab admini rejimi: "Modul yoqilgan" maydoni ko'rsatilmaydi (faqat superadmin) */
  ownSchool?: boolean
  /** Saqlangandan keyin oshadi (yangi elementlar kalitlari qulflanadi) */
  savedTick?: number
  /** Superadmin: umumiy qiymatlar rejimida tozalashni yoqish ko'rsatilmaydi (faqat maktab bo'yicha) */
  scope?: 'global' | 'school'
}>()
const emit = defineEmits<{
  'update:modelValue': [value: LeadsSettings]
  'toggle-flag': [key: LeadsKey, on: boolean]
}>()
const { t } = useI18n()

const SECTIONS: { id: string; keys: readonly LeadsKey[] }[] = [
  { id: 'general', keys: ['enabled', 'ownerScope', 'firstContactSlaHours'] },
  { id: 'lostReasons', keys: ['lostReasons'] },
  { id: 'documents', keys: ['documents'] },
  { id: 'interviewCriteria', keys: ['interviewCriteria'] },
  {
    id: 'reminders',
    keys: ['digestTime', 'quietFrom', 'quietTo', 'notifyTaskSoon', 'slaAlert', 'waitlistAlert'],
  },
  { id: 'messageTemplates', keys: ['messageTemplates'] },
  { id: 'retention', keys: ['retentionDays', 'wonRetentionDays', 'staleDays', 'purgeEnabled'] },
]
const allowed = computed<readonly LeadsKey[]>(() => (props.ownSchool ? LEADS_OWN_KEYS : LEADS_KEYS))
const sections = computed(() =>
  SECTIONS.map((s) => ({
    ...s,
    // purgeEnabled maktab adminiga faqat holat sifatida ko'rinadi (o'zgartira olmaydi)
    keys: s.keys.filter((k) => allowed.value.includes(k) || k === 'purgeEnabled'),
  })),
)

const enabled = (k: LeadsKey) => !props.flags || props.flags[k]
const flagOf = (k: LeadsKey) => (props.flags ? props.flags[k] : undefined)
const globalText = (k: LeadsKey) =>
  props.globalValues ? formatLeadsValue(t, k, props.globalValues[k]) : ''

function set<K extends keyof LeadsSettings>(key: K, value: LeadsSettings[K]) {
  emit('update:modelValue', { ...props.modelValue, [key]: value })
}
const num = (raw: string): number => (raw.trim() === '' ? NaN : Number(raw))
const numView = (n: number) => (Number.isNaN(n) ? '' : n)

const scopeOptions = computed(() => [
  { value: 'all', label: t('settingsLeads.options.ownerScope.all') },
  { value: 'own', label: t('settingsLeads.options.ownerScope.own') },
])
const LIST_KIND = {
  lostReasons: 'reasons',
  documents: 'documents',
  interviewCriteria: 'criteria',
} as const
const LIST_LEN = {
  lostReasons: LEADS_LIMITS.lostReasons.len,
  documents: LEADS_LIMITS.documents.len,
  interviewCriteria: LEADS_LIMITS.criteria.len,
} as const
type ListKey = keyof typeof LIST_KIND
const isList = (k: LeadsKey): k is ListKey => k in LIST_KIND
const SWITCHES = ['notifyTaskSoon', 'slaAlert', 'waitlistAlert'] as const
const DAYS = {
  retentionDays: { limit: LEADS_LIMITS.retention, testid: 'leads-retention' },
  wonRetentionDays: { limit: LEADS_LIMITS.wonRetention, testid: 'leads-won-retention' },
  staleDays: { limit: LEADS_LIMITS.stale, testid: 'leads-stale' },
} as const
type DaysKey = keyof typeof DAYS
const isDays = (k: LeadsKey): k is DaysKey => k in DAYS
/** purgeEnabled: umumiy qiymatlar rejimida yashiriladi (har bir maktab alohida yoqiladi) */
const hidden = (k: LeadsKey) => k === 'purgeEnabled' && props.scope === 'global'
const TIMES = ['digestTime', 'quietFrom', 'quietTo'] as const
</script>

<template>
  <div data-testid="leads-fields">
    <p
      v-if="ownSchool && !modelValue.enabled"
      class="border-b border-border py-3.5 text-sm text-fg-muted"
      data-testid="leads-disabled-note"
    >
      {{ t('settingsLeads.disabledNote') }}
    </p>
    <section
      v-for="s in sections"
      :key="s.id"
      class="border-b border-border py-1 last:border-b-0"
      :aria-labelledby="`leads-sec-${s.id}`"
      :data-testid="`leads-section-${s.id}`"
    >
      <h3
        :id="`leads-sec-${s.id}`"
        class="pt-3 text-[13px] font-semibold uppercase tracking-wide text-fg-muted"
      >
        {{ t(`settingsLeads.sections.${s.id}`) }}
      </h3>
      <div class="divide-y divide-border">
        <p
          v-if="s.id === 'retention' && scope === 'global'"
          class="py-3 text-[13px] text-fg-muted"
          data-testid="leads-purge-global-note"
        >
          {{ t('settingsLeads.purge.globalNote') }}
        </p>
        <div v-for="k in s.keys.filter((x) => !hidden(x))" :key="k">
          <SettingRow
            :label="t(`settingsLeads.fields.${k}.label`)"
            :hint="t(`settingsLeads.fields.${k}.hint`)"
            :flag="flagOf(k)"
            :global-text="globalText(k)"
            @toggle="emit('toggle-flag', k, $event)"
          >
            <div
              v-if="k === 'purgeEnabled' && ownSchool"
              class="sm:text-right"
              data-testid="leads-purge-status"
            >
              <BaseBadge :tone="modelValue.purgeEnabled ? 'danger' : 'neutral'">
                {{
                  modelValue.purgeEnabled
                    ? t('settingsLeads.purge.stateOn')
                    : t('settingsLeads.purge.stateOff')
                }}
              </BaseBadge>
              <p class="mt-1 text-[13px] text-fg-muted">
                {{ t('settingsLeads.purge.onlySuperadmin') }}
              </p>
            </div>
            <BaseSwitch
              v-else-if="
                k === 'enabled' ||
                k === 'purgeEnabled' ||
                (SWITCHES as readonly string[]).includes(k)
              "
              class="sm:justify-end"
              :model-value="modelValue[k as 'enabled']"
              :disabled="!enabled(k)"
              :aria-label="t(`settingsLeads.fields.${k}.label`)"
              :label="modelValue[k as 'enabled'] ? t('settings.yes') : t('settings.no')"
              :data-testid="`leads-switch-${k}`"
              @update:model-value="set(k as 'enabled', $event)"
            />
            <BaseSelect
              v-else-if="k === 'ownerScope'"
              :model-value="modelValue.ownerScope"
              :options="scopeOptions"
              :disabled="!enabled(k)"
              :aria-label="t('settingsLeads.fields.ownerScope.label')"
              data-testid="leads-owner-scope"
              @update:model-value="set('ownerScope', $event as 'all' | 'own')"
            />
            <BaseInput
              v-else-if="k === 'firstContactSlaHours'"
              :model-value="numView(modelValue.firstContactSlaHours)"
              type="number"
              inputmode="numeric"
              :min="LEADS_LIMITS.sla.min"
              :max="LEADS_LIMITS.sla.max"
              :disabled="!enabled(k)"
              :aria-label="t('settingsLeads.fields.firstContactSlaHours.label')"
              :error="errors.firstContactSlaHours"
              data-testid="leads-sla"
              @update:model-value="set('firstContactSlaHours', num($event))"
            />
            <BaseInput
              v-else-if="isDays(k)"
              :model-value="numView(modelValue[k])"
              type="number"
              inputmode="numeric"
              :min="DAYS[k].limit.min"
              :max="DAYS[k].limit.max"
              :disabled="!enabled(k)"
              :aria-label="t(`settingsLeads.fields.${k}.label`)"
              :error="errors[k]"
              :data-testid="DAYS[k].testid"
              @update:model-value="set(k, num($event))"
            />
            <BaseInput
              v-else-if="(TIMES as readonly string[]).includes(k)"
              :model-value="modelValue[k as 'digestTime']"
              type="time"
              :disabled="!enabled(k)"
              :aria-label="t(`settingsLeads.fields.${k}.label`)"
              :error="errors[k]"
              :data-testid="`leads-time-${k}`"
              @update:model-value="set(k as 'digestTime', $event)"
            />
          </SettingRow>
          <div v-if="isList(k)" class="pb-4">
            <LeadsListEditor
              :kind="LIST_KIND[k]"
              :model-value="modelValue[k]"
              :label="t(`settingsLeads.fields.${k}.item`)"
              :max-len="LIST_LEN[k]"
              :disabled="!enabled(k)"
              :error="errors[k]"
              :reset-token="savedTick"
              @update:model-value="set(k, $event as never)"
            />
          </div>
          <div v-else-if="k === 'messageTemplates'" class="pb-4">
            <LeadsTemplatesEditor
              :model-value="modelValue.messageTemplates"
              :disabled="!enabled(k)"
              :error="errors.messageTemplates"
              :reset-token="savedTick"
              @update:model-value="set('messageTemplates', $event)"
            />
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
