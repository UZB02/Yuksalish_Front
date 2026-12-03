<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { TelegramMessageSettings } from '@/api/types'
import { applyChanges } from '@/utils/scopeSettings'
import { formatTelegramSetting } from '@/utils/telegramFormat'
import {
  DEFAULT_TELEGRAM_FORM,
  TELEGRAM_KEYS,
  validateTelegramSettings,
  type TelegramKey,
} from '@/utils/telegramForm'
import SettingsScopeEditor from './SettingsScopeEditor.vue'
import TelegramFields from './TelegramFields.vue'

/** Xabarlar sozlamalari: superadminda "Xodimlar boti" qatori ichida, maktab adminida alohida bo'lim. */
defineProps<{ ownSchool: boolean }>()
const { t } = useI18n()
</script>

<template>
  <section class="space-y-3" data-testid="telegram-messages">
    <div>
      <h3 class="text-sm font-semibold text-fg">{{ t('settingsTelegram.messagesTitle') }}</h3>
      <p class="mt-0.5 text-xs text-fg-muted">{{ t('settingsTelegram.messagesText') }}</p>
    </div>
    <SettingsScopeEditor
      kind="telegram"
      :keys="TELEGRAM_KEYS"
      :defaults="DEFAULT_TELEGRAM_FORM"
      :own-school="ownSchool"
      label-prefix="settingsTelegram.fields"
      :validate="(v: TelegramMessageSettings) => validateTelegramSettings(v, t)"
      :format="(k: TelegramKey, v: TelegramMessageSettings) => formatTelegramSetting(t, k, v[k])"
    >
      <template #fields="{ values, errors, flags, globalValues, set, toggleFlag }">
        <TelegramFields
          :model-value="values"
          :errors="errors"
          :flags="flags"
          :global-values="globalValues"
          @update:model-value="applyChanges(values, $event, TELEGRAM_KEYS, set)"
          @toggle-flag="toggleFlag"
        />
      </template>
    </SettingsScopeEditor>
  </section>
</template>
