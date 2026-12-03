<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { CircleHelp } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { telegramApi } from '@/api/telegram.api'
import type { BackupConfig, TelegramConfig, TelegramMe } from '@/api/types'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { useAuthStore } from '@/stores/auth'
import BackupBotPanel from './BackupBotPanel.vue'
import SettingsCard from './SettingsCard.vue'
import TelegramBotConnection from './TelegramBotConnection.vue'
import TelegramMessagesSection from './TelegramMessagesSection.vue'

const { t, tm, rt } = useI18n()
const auth = useAuthStore()
// Davomat sozlamalari bilan bir xil ruxsat: maktab admini faqat o'z maktabi, superadmin - global + maktab
const ownSchool = computed(() => !auth.isSuperadmin)

// Maktab admini bot tokenini ko'rmaydi: faqat bot ulanganmi (agar server aytsa)
const me = ref<TelegramMe | null>(null)
onMounted(async () => {
  if (auth.isSuperadmin) return
  try {
    me.value = await telegramApi.me()
  } catch {
    me.value = null
  }
})
// Zaxira boti: ulanish komponenti konfigni beradi, panel shundan foydalanadi
const backupCfg = ref<BackupConfig | null>(null)
const onBackupConfig = (c: TelegramConfig | BackupConfig) => (backupCfg.value = c as BackupConfig)
const showStatus = computed(() => !auth.isSuperadmin && !!me.value?.available)

// "Bot qanday yaratiladi" yo'riqnomasi: uch botga umumiy, bitta joyda (modal)
const guideOpen = ref(false)
const guide = computed(() =>
  (tm('telegram.settings.guide') as unknown[]).map((m) => rt(m as never)),
)
</script>

<template>
  <div class="space-y-6" data-testid="telegram-tab">
    <!-- Superadmin: uch bot bitta kartada, har biri ochiladigan qator -->
    <SettingsCard v-if="auth.isSuperadmin" data-testid="telegram-bots-card">
      <template #header>
        <h3 class="text-sm font-semibold text-fg">{{ t('settingsTelegram.botsTitle') }}</h3>
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-primary-700 hover:bg-surface-muted"
          data-testid="telegram-guide-link"
          @click="guideOpen = true"
        >
          <CircleHelp class="h-4 w-4" aria-hidden="true" />
          {{ t('telegram.settings.guideTitle') }}
        </button>
      </template>
      <div class="divide-y divide-border">
        <div data-testid="telegram-connection-card">
          <TelegramBotConnection :title="t('settingsTelegram.staffTitle')">
            <TelegramMessagesSection :own-school="ownSchool" />
          </TelegramBotConnection>
        </div>
        <!-- Ota-onalar boti: xodim botidan alohida token -->
        <div data-testid="parents-telegram-card">
          <TelegramBotConnection
            kind="parents"
            :title="t('settingsTelegram.parentsTitle')"
            :description="t('settingsTelegram.parentsHint')"
          />
        </div>
        <!-- Zaxira boti: bazani shifrlab Telegramga yuboradi -->
        <div data-testid="backup-telegram-card">
          <TelegramBotConnection
            kind="backup"
            :title="t('settingsTelegram.backupTitle')"
            :description="t('settingsTelegram.backupHint')"
            @config="onBackupConfig"
          >
            <BackupBotPanel v-if="backupCfg && backupCfg.sendTime" :config="backupCfg" />
          </TelegramBotConnection>
        </div>
      </div>
    </SettingsCard>

    <template v-else>
      <SettingsCard
        v-if="showStatus"
        :title="t('settingsTelegram.connectionTitle')"
        data-testid="telegram-readonly-status"
      >
        <div class="flex flex-wrap items-center gap-2 py-3.5">
          <BaseBadge tone="success">{{ t('settingsTelegram.botConnected') }}</BaseBadge>
          <a
            v-if="me?.botUsername"
            :href="`https://t.me/${me.botUsername}`"
            target="_blank"
            rel="noopener noreferrer"
            class="text-sm font-medium text-primary-700 hover:underline"
          >
            @{{ me.botUsername }}
          </a>
        </div>
      </SettingsCard>
      <TelegramMessagesSection :own-school="ownSchool" />
    </template>

    <BaseModal
      :open="guideOpen"
      :title="t('telegram.settings.guideTitle')"
      @close="guideOpen = false"
    >
      <ol class="list-decimal space-y-1.5 pl-5 text-sm text-fg-muted" data-testid="telegram-guide">
        <li v-for="(step, i) in guide" :key="i">{{ step }}</li>
      </ol>
      <p class="mt-3 text-xs text-fg-muted">{{ t('telegram.settings.guideSeparate') }}</p>
    </BaseModal>
  </div>
</template>
