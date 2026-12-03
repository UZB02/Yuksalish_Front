<script setup lang="ts">
import { ref, watch } from 'vue'
import { AlertTriangle, Download } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { telegramApi } from '@/api/telegram.api'
import type { BackupConfig } from '@/api/types'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseCheckbox from '@/components/ui/BaseCheckbox.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { useConfirm } from '@/composables/useConfirm'
import { useToast } from '@/composables/useToast'
import { downloadBlob, generateBackupKey } from '@/utils/backupCrypto'
import { errorMessage } from '@/utils/errors'

const props = defineProps<{ open: boolean; hasKey: boolean }>()
const emit = defineEmits<{ close: []; installed: [config: BackupConfig] }>()

const { t } = useI18n()
const toast = useToast()
const { confirm } = useConfirm()

// Yopiq kalit matni FAQAT shu yerda, xotirada; yopilganda yoki o'rnatilganda null
const recipient = ref<string | null>(null)
const fileText = ref<string | null>(null)
const fileName = ref<string | null>(null)
const generating = ref(false)
const downloaded = ref(false)
const saved = ref(false)
const installing = ref(false)

function reset() {
  recipient.value = null
  fileText.value = null
  fileName.value = null
  downloaded.value = false
  saved.value = false
}

watch(
  () => props.open,
  async (isOpen) => {
    reset()
    if (!isOpen) return
    generating.value = true
    try {
      const k = await generateBackupKey()
      if (!props.open) return
      recipient.value = k.recipient
      fileText.value = k.fileText
      fileName.value = k.fileName
    } catch {
      toast.error(t('backupBot.keygen.failed'))
      emit('close')
    } finally {
      generating.value = false
    }
  },
  { immediate: true },
)

function download() {
  if (!fileText.value || !fileName.value) return
  downloadBlob(new Blob([fileText.value], { type: 'text/plain' }), fileName.value)
  downloaded.value = true
}

async function close() {
  if (installing.value) return
  // Yuklab olingan, lekin o'rnatilmagan kalit: tasodifan (Escape) tashlanib, ikki xil fayl paydo bo'lmasin
  if (
    downloaded.value &&
    !(await confirm({
      title: t('backupBot.keygen.discardTitle'),
      message: t('backupBot.keygen.discardMessage'),
      confirmText: t('backupBot.keygen.discardConfirm'),
      variant: 'danger',
    }))
  )
    return
  reset()
  emit('close')
}

async function install() {
  if (!recipient.value || !saved.value) return
  installing.value = true
  try {
    const cfg = await telegramApi.updateBackupConfig({ publicKey: recipient.value })
    toast.success(t('backupBot.keygen.installed'))
    reset()
    emit('installed', cfg)
  } catch (e) {
    toast.error(errorMessage(e, t))
  } finally {
    installing.value = false
  }
}
</script>

<template>
  <BaseModal :open="open" :title="t('backupBot.keygen.title')" persistent @close="close">
    <div class="space-y-3">
      <p
        v-if="hasKey"
        role="alert"
        class="flex items-start gap-2 rounded-lg bg-warning-soft p-3 text-sm text-warning"
        data-testid="backup-keygen-replace"
      >
        <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        {{ t('backupBot.keygen.replaceWarning') }}
      </p>
      <p
        role="alert"
        class="flex items-start gap-2 rounded-lg bg-danger-soft p-3 text-sm font-medium text-danger"
      >
        <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        {{ t('backupBot.keygen.bigWarning') }}
      </p>
      <p v-if="generating" class="text-sm text-fg-muted">{{ t('backupBot.keygen.generating') }}</p>
      <template v-else-if="recipient">
        <p class="break-all rounded-lg bg-surface-muted p-3 font-mono text-xs text-fg-muted">
          {{ recipient.slice(0, 24) }}…{{ recipient.slice(-8) }}
        </p>
        <BaseButton variant="secondary" data-testid="backup-keygen-download" @click="download">
          <Download class="h-4 w-4" aria-hidden="true" />
          {{ t('backupBot.keygen.download') }}
        </BaseButton>
        <BaseCheckbox
          v-model="saved"
          :disabled="!downloaded"
          :label="t('backupBot.keygen.savedCheck')"
          data-testid="backup-keygen-saved"
        />
      </template>
    </div>
    <template #footer>
      <BaseButton
        variant="secondary"
        :disabled="installing"
        data-testid="backup-keygen-cancel"
        @click="close"
      >
        {{ t('common.cancel') }}
      </BaseButton>
      <BaseButton
        :loading="installing"
        :disabled="!saved || !downloaded || !recipient"
        data-testid="backup-keygen-install"
        @click="install"
      >
        {{ t('backupBot.keygen.install') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
