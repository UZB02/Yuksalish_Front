<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { ChevronDown, HeartHandshake, Send, Users } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { telegramApi } from '@/api/telegram.api'
import type { BackupConfig, TelegramConfig } from '@/api/types'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseSwitch from '@/components/ui/BaseSwitch.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { useConfirm } from '@/composables/useConfirm'
import { useToast } from '@/composables/useToast'
import { applyServerErrors, errorMessage } from '@/utils/errors'
import { formatDateTime } from '@/utils/format'

const props = withDefaults(
  defineProps<{
    kind?: 'staff' | 'parents' | 'backup'
    /** Qator nomi (masalan "Xodimlar boti") */
    title?: string
    /** Ochilgan qism tepasidagi qisqa tavsif */
    description?: string
  }>(),
  { kind: 'staff', title: '', description: '' },
)
// Zaxira kartasi umumiy konfigni (publicKey, qabul qiluvchilar...) shu yerdan oladi
const emit = defineEmits<{ config: [config: TelegramConfig | BackupConfig] }>()

const { t } = useI18n()
const toast = useToast()
const { confirm } = useConfirm()

const isParents = computed(() => props.kind === 'parents')
const isBackup = computed(() => props.kind === 'backup')
// Bir sahifada uch karta: testid va nomlar ota-onalar/zaxira botida alohida
const id = (name: string) => (props.kind === 'staff' ? name : `${props.kind}-${name}`)
const api = computed(() => {
  if (isParents.value)
    return {
      get: telegramApi.getParentsConfig,
      update: telegramApi.updateParentsConfig,
      remove: telegramApi.deleteParentsConfig,
    }
  if (isBackup.value)
    return {
      get: telegramApi.getBackupConfig,
      update: telegramApi.updateBackupConfig,
      remove: telegramApi.deleteBackupConfig,
    }
  return {
    get: telegramApi.getConfig,
    update: telegramApi.updateConfig,
    remove: telegramApi.deleteConfig,
  }
})
// Zaxira botida token faqat bazada: source maydoni yo'q
const canDelete = computed(
  () => !!config.value?.configured && (isBackup.value || config.value.source === 'db'),
)

const config = ref<TelegramConfig | null>(null)
watch(config, (c) => c && emit('config', c))
const loading = ref(true)
const token = ref('')
const tokenError = ref('')
const saving = ref(false)
const toggling = ref(false)
const deleting = ref(false)

const statusTone = computed(() => {
  const s = config.value?.status
  return s === 'running' ? 'success' : s === 'error' ? 'danger' : 'neutral'
})
const statusLabel = computed(() => {
  if (!config.value?.configured) return t('telegram.settings.notConfigured')
  return t(`telegram.settings.${config.value.status}`)
})
const placeholder = computed(() =>
  config.value?.tokenLast4 ? `••••••${config.value.tokenLast4}` : '123456789:AA...',
)
const tokenLabel = computed(() =>
  t(
    isBackup.value
      ? 'telegram.settings.backupTokenLabel'
      : isParents.value
        ? 'telegram.settings.parentsTokenLabel'
        : 'telegram.settings.tokenLabel',
  ),
)
const pick = (staff: string, parents: string, backup: string) =>
  t(`telegram.settings.${isBackup.value ? backup : isParents.value ? parents : staff}`)
const icon = computed(() => (isBackup.value ? Send : isParents.value ? HeartHandshake : Users))
// Qator ostidagi qisqa matn: bot bo'lmasa - holat, zaxira botida oxirgi muvaffaqiyatli yuborish vaqti
const lastBackupAt = computed(() => {
  if (!isBackup.value) return null
  const d = (config.value as BackupConfig | null)?.lastDelivery
  return d && (d.status === 'sent' || d.status === 'partial') ? (d.finishedAt ?? d.startedAt) : null
})

// Boshlang'ich holat: hammasi yopiq, faqat tokeni yo'q bot ochiq. Bir nechtasi bir vaqtda ochiq bo'la oladi
const open = ref(false)
const panelId = `bot-panel-${props.kind}`

async function load() {
  try {
    config.value = await api.value.get()
    open.value = !config.value.configured
  } catch (e) {
    toast.error(errorMessage(e, t))
  } finally {
    loading.value = false
  }
}
onMounted(load)

async function save() {
  tokenError.value = ''
  const value = token.value.trim()
  if (!value) {
    tokenError.value = t('telegram.settings.tokenRequired')
    return
  }
  saving.value = true
  try {
    config.value = await api.value.update({ token: value })
    token.value = ''
    toast.success(t('telegram.settings.connected', { username: `@${config.value.botUsername}` }))
  } catch (e) {
    const setErrors = (m: Record<string, string>) => (tokenError.value = m.token ?? '')
    if (!applyServerErrors(e, setErrors, ['token'])) toast.error(errorMessage(e, t))
  } finally {
    saving.value = false
  }
}

async function toggle(enabled: boolean) {
  toggling.value = true
  try {
    config.value = await api.value.update({ enabled })
    toast.success(t(enabled ? 'telegram.settings.enabledOn' : 'telegram.settings.enabledOff'))
  } catch (e) {
    toast.error(errorMessage(e, t))
  } finally {
    toggling.value = false
  }
}

async function remove() {
  const ok = await confirm({
    title: pick('deleteTitle', 'parentsDeleteTitle', 'backupDeleteTitle'),
    message: pick('deleteMessage', 'parentsDeleteMessage', 'backupDeleteMessage'),
    confirmText: pick('delete', 'parentsDelete', 'parentsDelete'),
    variant: 'danger',
  })
  if (!ok) return
  deleting.value = true
  try {
    config.value = await api.value.remove()
    token.value = ''
    tokenError.value = ''
    toast.success(pick('deleted', 'parentsDeleted', 'backupDeleted'))
  } catch (e) {
    toast.error(errorMessage(e, t))
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <div :data-testid="id('telegram-connection')">
    <div v-if="loading" class="flex items-center gap-3 px-4 py-3.5 sm:px-5" aria-busy="true">
      <Skeleton class="h-9 w-9 rounded-lg" />
      <Skeleton class="h-4 w-1/3" />
    </div>
    <template v-else-if="config">
      <!-- Ixcham qator: bosilganda ochiladi/yopiladi. Kalit va havola bosilganda qator ochilmaydi -->
      <div
        class="flex cursor-pointer items-center gap-3 px-4 py-3 hover:bg-surface-muted/60 sm:px-5"
        :data-testid="id('telegram-status')"
        @click="open = !open"
      >
        <span
          class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-100 text-primary-700"
          aria-hidden="true"
        >
          <component :is="icon" class="h-[18px] w-[18px]" />
        </span>
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2">
            <h3 class="min-w-0 truncate text-sm font-medium text-fg">{{ title }}</h3>
            <BaseBadge :tone="statusTone" :data-testid="id('telegram-status-badge')">
              {{ statusLabel }}
            </BaseBadge>
          </div>
          <p class="flex flex-wrap items-center gap-x-1.5 text-xs text-fg-muted">
            <a
              v-if="config.botUsername"
              :href="`https://t.me/${config.botUsername}`"
              target="_blank"
              rel="noopener noreferrer"
              class="font-medium text-primary-700 hover:underline"
              :data-testid="id('telegram-bot-link')"
              @click.stop
            >
              @{{ config.botUsername }}
            </a>
            <span v-else>{{ t('telegram.settings.noToken') }}</span>
            <span v-if="lastBackupAt" :data-testid="id('telegram-last-backup')">
              · {{ t('telegram.settings.lastBackup', { time: formatDateTime(lastBackupAt) }) }}
            </span>
          </p>
        </div>
        <div v-if="config.configured" class="shrink-0" @click.stop>
          <BaseSwitch
            :model-value="config.enabled"
            :aria-label="t('telegram.settings.enabled')"
            :disabled="toggling"
            :data-testid="id('telegram-enabled')"
            @update:model-value="toggle"
          />
        </div>
        <button
          type="button"
          class="shrink-0 rounded-lg p-1.5 text-fg-muted hover:bg-surface-muted hover:text-fg"
          :aria-expanded="open"
          :aria-controls="panelId"
          :aria-label="`${title}: ${t(open ? 'telegram.settings.collapse' : 'telegram.settings.expand')}`"
          :data-testid="id('telegram-toggle')"
          @click.stop="open = !open"
        >
          <ChevronDown class="h-4 w-4 transition-transform" :class="open ? 'rotate-180' : ''" />
        </button>
      </div>

      <!-- v-show: yopilganda ham komponentlar tirik qoladi (tahrir qilinayotgan sozlamalar yo'qolmasin) -->
      <div
        v-show="open"
        :id="panelId"
        class="space-y-4 border-t border-border bg-surface-muted/50 px-4 py-4 sm:pl-[4.25rem] sm:pr-5"
        :data-testid="id('telegram-panel')"
      >
        <p v-if="description" class="text-xs text-fg-muted">{{ description }}</p>
        <p
          v-if="config.status === 'error' && config.lastError"
          class="break-words rounded-lg bg-danger-soft p-3 text-sm text-danger"
          :data-testid="id('telegram-last-error')"
        >
          {{ config.lastError }}
        </p>
        <p
          v-if="config.source === 'env'"
          class="text-xs text-fg-muted"
          :data-testid="id('telegram-env')"
        >
          {{ t('telegram.settings.sourceEnv') }}
        </p>

        <form novalidate class="space-y-2" @submit.prevent="save">
          <BaseInput
            v-model="token"
            type="password"
            autocomplete="off"
            spellcheck="false"
            :label="tokenLabel"
            :hint="t('telegram.settings.tokenHint')"
            :placeholder="placeholder"
            :error="tokenError"
            :data-testid="id('telegram-token')"
          />
          <div class="flex flex-wrap items-center gap-2">
            <BaseButton
              type="submit"
              size="sm"
              :loading="saving"
              :data-testid="id('telegram-save')"
            >
              {{ t('telegram.settings.verify') }}
            </BaseButton>
            <BaseButton
              v-if="canDelete"
              type="button"
              variant="ghost"
              size="sm"
              class="!text-danger hover:!bg-danger-soft"
              :loading="deleting"
              :data-testid="id('telegram-delete')"
              @click="remove"
            >
              {{ t('telegram.settings.delete') }}
            </BaseButton>
          </div>
        </form>

        <slot />
      </div>
    </template>
  </div>
</template>
