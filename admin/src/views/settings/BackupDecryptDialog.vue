<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import {
  BackupCryptoException,
  decryptBackup,
  downloadBlob,
  orderParts,
  parseIdentities,
  sha256Hex,
} from '@/utils/backupCrypto'
import { formatBytes } from '@/utils/importFile'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()

const files = ref<File[]>([])
const keyFile = ref<File | null>(null)
const expectedSha = ref('')
const sha = ref<string | null>(null)
const error = ref<string | null>(null)
const busy = ref(false)
const done = ref(false)

function reset() {
  files.value = []
  keyFile.value = null
  expectedSha.value = ''
  sha.value = null
  error.value = null
  done.value = false
}
watch(
  () => props.open,
  () => reset(),
)

const errText = (e: unknown) =>
  e instanceof BackupCryptoException
    ? t(`backupBot.decrypt.errors.${e.code}`, { detail: e.detail ?? '' })
    : t('backupBot.decrypt.errors.decryptFailed')

const totalSize = computed(() => files.value.reduce((s, f) => s + f.size, 0))
const shaMatch = computed(() => {
  const exp = expectedSha.value.trim().toLowerCase()
  if (!sha.value || !exp) return null
  return exp === sha.value
})

/** Qismlar tanlanganda: tartiblash tekshiriladi va xesh hisoblanadi */
async function onFiles(e: Event) {
  const input = e.target as HTMLInputElement
  files.value = Array.from(input.files ?? [])
  sha.value = null
  error.value = null
  done.value = false
  if (!files.value.length) return
  try {
    const ordered = orderParts(files.value)
    sha.value = await sha256Hex(new Blob(ordered.files))
  } catch (err) {
    error.value = errText(err)
  }
}
function onKey(e: Event) {
  keyFile.value = (e.target as HTMLInputElement).files?.[0] ?? null
  error.value = null
  done.value = false
}

async function run() {
  error.value = null
  done.value = false
  busy.value = true
  try {
    if (!files.value.length) throw new BackupCryptoException('noFiles')
    if (!keyFile.value) throw new BackupCryptoException('noKey')
    const ordered = orderParts(files.value)
    const identities = parseIdentities(await keyFile.value.text())
    const out = await decryptBackup(ordered.files, identities)
    downloadBlob(out, ordered.outputName)
    done.value = true
  } catch (e) {
    error.value = errText(e)
  } finally {
    busy.value = false
  }
}

function close() {
  if (busy.value) return
  reset()
  emit('close')
}
</script>

<template>
  <BaseModal :open="open" :title="t('backupBot.decrypt.title')" persistent @close="close">
    <div class="space-y-4">
      <p class="text-sm text-fg-muted">{{ t('backupBot.decrypt.intro') }}</p>

      <label class="block text-sm font-medium text-fg">
        {{ t('backupBot.decrypt.filesLabel') }}
        <input
          type="file"
          multiple
          class="mt-1 block w-full text-sm text-fg-muted file:mr-3 file:rounded-lg file:border-0 file:bg-surface-muted file:px-3 file:py-2 file:text-sm file:font-medium file:text-fg"
          data-testid="backup-decrypt-files"
          @change="onFiles"
        />
      </label>
      <p v-if="files.length" class="text-xs text-fg-muted">
        {{ t('backupBot.decrypt.selected', { n: files.length, size: formatBytes(totalSize) }) }}
      </p>

      <label class="block text-sm font-medium text-fg">
        {{ t('backupBot.decrypt.keyLabel') }}
        <input
          type="file"
          accept=".txt,text/plain"
          class="mt-1 block w-full text-sm text-fg-muted file:mr-3 file:rounded-lg file:border-0 file:bg-surface-muted file:px-3 file:py-2 file:text-sm file:font-medium file:text-fg"
          data-testid="backup-decrypt-key"
          @change="onKey"
        />
      </label>

      <div
        v-if="sha"
        class="rounded-lg bg-surface-muted p-3 text-xs"
        data-testid="backup-decrypt-sha"
      >
        <p class="font-medium text-fg">{{ t('backupBot.decrypt.shaTitle') }}</p>
        <p class="mt-1 break-all font-mono text-fg-muted">{{ sha }}</p>
        <div class="mt-2">
          <BaseInput
            v-model="expectedSha"
            class="font-mono"
            autocomplete="off"
            spellcheck="false"
            :aria-label="t('backupBot.decrypt.shaCompare')"
            :placeholder="t('backupBot.decrypt.shaCompare')"
            data-testid="backup-decrypt-expected"
          />
        </div>
        <p
          v-if="shaMatch !== null"
          class="mt-2 flex items-center gap-1.5 font-medium"
          :class="shaMatch ? 'text-success' : 'text-danger'"
          data-testid="backup-decrypt-sha-result"
        >
          <component :is="shaMatch ? CheckCircle2 : XCircle" class="h-4 w-4" aria-hidden="true" />
          {{ shaMatch ? t('backupBot.decrypt.shaMatch') : t('backupBot.decrypt.shaMismatch') }}
        </p>
      </div>

      <p
        v-if="error"
        role="alert"
        class="rounded-lg bg-danger-soft p-3 text-sm text-danger"
        data-testid="backup-decrypt-error"
      >
        {{ error }}
      </p>
      <p
        v-if="done"
        role="status"
        class="flex items-start gap-2 rounded-lg bg-warning-soft p-3 text-sm text-warning"
        data-testid="backup-decrypt-done"
      >
        <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        {{ t('backupBot.decrypt.doneWarning') }}
      </p>
      <p class="text-xs text-fg-muted">{{ t('backupBot.decrypt.localOnly') }}</p>
    </div>
    <template #footer>
      <BaseButton variant="secondary" :disabled="busy" @click="close">
        {{ t('common.close') }}
      </BaseButton>
      <BaseButton :loading="busy" data-testid="backup-decrypt-run" @click="run">
        {{ busy ? t('backupBot.decrypt.running') : t('backupBot.decrypt.run') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
