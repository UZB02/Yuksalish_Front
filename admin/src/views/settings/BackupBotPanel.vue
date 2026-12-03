<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { AlertTriangle, ChevronDown, Copy, KeyRound, Link2, LockOpen, Send } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { telegramApi } from '@/api/telegram.api'
import { isApiError } from '@/api/errors'
import type { BackupConfig, BackupDelivery } from '@/api/types'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import { useConfirm } from '@/composables/useConfirm'
import { useToast } from '@/composables/useToast'
import { applyServerErrors, errorMessage } from '@/utils/errors'
import { formatDateTime } from '@/utils/format'
import { formatBytes } from '@/utils/importFile'
import BackupDecryptDialog from './BackupDecryptDialog.vue'
import BackupKeyDialog from './BackupKeyDialog.vue'
import SettingRow from './SettingRow.vue'

const props = defineProps<{ config: BackupConfig }>()

const { t } = useI18n()
const toast = useToast()
const { confirm } = useConfirm()

/** "Hozir yuborish"dan keyin tarixni yangilashdan oldingi kutish */
const REFRESH_AFTER_MS = 4000
/** Tarix jadvalida bir bosishda ko'rsatiladigan qatorlar */
const PAGE = 5

const cfg = ref<BackupConfig>(props.config)
// Token/holat o'zgarsa ota-komponent yangi konfig beradi: qolgan maydonlar ham yangilanadi
watch(
  () => props.config,
  (c) => {
    cfg.value = c
    publicKey.value = c.publicKey ?? ''
    sendTime.value = c.sendTime
  },
)

const publicKey = ref(props.config.publicKey ?? '')
const sendTime = ref(props.config.sendTime)
const errors = ref<Record<string, string>>({})
const saving = ref(false)
const linking = ref(false)
const sending = ref(false)
const keyDialog = ref(false)
const decryptDialog = ref(false)
const link = ref<{ url: string; expiresAt: string } | null>(null)
const history = ref<BackupDelivery[]>([])
const historyLoaded = ref(false)
let refreshTimer: ReturnType<typeof setTimeout> | null = null

const dirty = computed(
  () =>
    publicKey.value.trim() !== (cfg.value.publicKey ?? '') || sendTime.value !== cfg.value.sendTime,
)
const latest = computed(() => cfg.value.latestFile)

const errMsg = (e: unknown) =>
  // 409/429: server aniq sababni yozadi (masalan "10 daqiqada bir marta")
  isApiError(e) &&
  (e.status === 409 || e.status === 429) &&
  e.message &&
  !/^Request failed/.test(e.message)
    ? e.message
    : errorMessage(e, t)

async function loadHistory() {
  try {
    history.value = await telegramApi.getBackupDeliveries()
  } catch (e) {
    toast.error(errorMessage(e, t))
  } finally {
    historyLoaded.value = true
  }
}
loadHistory()

async function save() {
  errors.value = {}
  saving.value = true
  try {
    cfg.value = await telegramApi.updateBackupConfig({
      publicKey: publicKey.value.trim(),
      sendTime: sendTime.value,
    })
    publicKey.value = cfg.value.publicKey ?? ''
    sendTime.value = cfg.value.sendTime
    toast.success(t('backupBot.saved'))
  } catch (e) {
    const set = (m: Record<string, string>) => (errors.value = m)
    if (!applyServerErrors(e, set, ['publicKey', 'sendTime'])) toast.error(errMsg(e))
  } finally {
    saving.value = false
  }
}

function onKeyInstalled(c: BackupConfig) {
  keyDialog.value = false
  cfg.value = c
  publicKey.value = c.publicKey ?? ''
  sendTime.value = c.sendTime
}

async function connect() {
  linking.value = true
  try {
    const info = await telegramApi.createBackupLink()
    link.value = { url: info.url, expiresAt: info.expiresAt }
    window.open(info.url, '_blank', 'noopener,noreferrer')
  } catch (e) {
    toast.error(errMsg(e))
  } finally {
    linking.value = false
  }
}

async function unlink(userId: string, name: string) {
  const ok = await confirm({
    title: t('backupBot.unlinkTitle'),
    message: t('backupBot.unlinkMessage', { name }),
    confirmText: t('backupBot.unlink'),
    variant: 'danger',
  })
  if (!ok) return
  try {
    await telegramApi.removeBackupRecipient(userId)
    cfg.value = {
      ...cfg.value,
      recipients: cfg.value.recipients.filter((r) => r.userId !== userId),
    }
    toast.success(t('backupBot.unlinked'))
  } catch (e) {
    toast.error(errMsg(e))
  }
}

async function sendNow() {
  sending.value = true
  try {
    await telegramApi.sendBackupNow()
    toast.success(t('backupBot.sendStarted'))
    if (refreshTimer) clearTimeout(refreshTimer)
    refreshTimer = setTimeout(loadHistory, REFRESH_AFTER_MS)
  } catch (e) {
    toast.error(errMsg(e))
  } finally {
    sending.value = false
  }
}
onBeforeUnmount(() => refreshTimer && clearTimeout(refreshTimer))

async function copySha(sha: string) {
  try {
    await navigator.clipboard.writeText(sha)
    toast.success(t('backupBot.copied'))
  } catch {
    toast.error(t('errors.unknown'))
  }
}

const statusTone = (s: BackupDelivery['status']) =>
  s === 'sent' ? 'success' : s === 'failed' ? 'danger' : s === 'partial' ? 'warning' : 'neutral'
const historyOpen = ref(false)
const historyFilter = ref<'all' | 'errors'>('all')
const shown = ref(PAGE)
// "Xatolar": failed va partial (qisman yetkazilmagan ham e'tibor talab qiladi)
const filtered = computed(() =>
  historyFilter.value === 'all'
    ? history.value
    : history.value.filter((d) => d.status === 'failed' || d.status === 'partial'),
)
const visible = computed(() => filtered.value.slice(0, shown.value))
function setFilter(f: 'all' | 'errors') {
  historyFilter.value = f
  shown.value = PAGE
}
const mb = (n: number) => (n / 1024 / 1024).toFixed(1)
const size = (d: BackupDelivery) => formatBytes(d.encryptedSize ?? d.originalSize)
</script>

<template>
  <div class="divide-y divide-border" data-testid="backup-panel">
    <form novalidate @submit.prevent="save">
      <SettingRow :label="t('backupBot.keyLabel')" :hint="t('backupBot.keyHint')">
        <BaseInput
          v-model="publicKey"
          class="font-mono"
          autocomplete="off"
          spellcheck="false"
          :aria-label="t('backupBot.keyLabel')"
          :placeholder="t('backupBot.keyPlaceholder')"
          :error="errors.publicKey"
          data-testid="backup-public-key"
        />
        <div class="mt-2 flex sm:justify-end">
          <BaseButton variant="secondary" data-testid="backup-keygen" @click="keyDialog = true">
            <KeyRound class="h-4 w-4" aria-hidden="true" />
            {{ t('backupBot.keygen.button') }}
          </BaseButton>
        </div>
      </SettingRow>
      <SettingRow :label="t('backupBot.timeLabel')" :hint="t('backupBot.timeHint')">
        <BaseInput
          v-model="sendTime"
          type="time"
          :aria-label="t('backupBot.timeLabel')"
          :error="errors.sendTime"
          data-testid="backup-send-time"
        />
        <div class="mt-2 flex sm:justify-end">
          <BaseButton type="submit" :loading="saving" :disabled="!dirty" data-testid="backup-save">
            {{ t('backupBot.save') }}
          </BaseButton>
        </div>
      </SettingRow>
    </form>

    <section class="py-3.5" data-testid="backup-recipients">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="text-sm font-medium text-fg">{{ t('backupBot.recipientsTitle') }}</h3>
        <BaseButton
          variant="secondary"
          :loading="linking"
          :disabled="!cfg.configured"
          :title="cfg.configured ? undefined : t('backupBot.notConfigured')"
          data-testid="backup-connect"
          @click="connect"
        >
          <Link2 class="h-4 w-4" aria-hidden="true" />
          {{ t('backupBot.connect') }}
        </BaseButton>
      </div>
      <p
        v-if="link"
        class="mt-2 break-all rounded-lg bg-surface-muted p-3 text-xs text-fg-muted"
        data-testid="backup-link"
      >
        {{ t('backupBot.linkInfo') }}
        <a
          :href="link.url"
          target="_blank"
          rel="noopener noreferrer"
          class="font-medium text-primary-700 hover:underline"
          >{{ link.url }}</a
        >
      </p>
      <p v-if="!cfg.recipients.length" class="mt-2 text-sm text-fg-muted">
        {{ t('backupBot.recipientsEmpty') }}
      </p>
      <ul v-else class="mt-2 divide-y divide-border" role="list">
        <li
          v-for="r in cfg.recipients"
          :key="r.userId"
          class="flex flex-wrap items-center justify-between gap-2 py-2"
          data-testid="backup-recipient"
        >
          <div class="min-w-0">
            <p class="truncate text-sm font-medium text-fg">{{ r.fullName || r.username }}</p>
            <p class="text-xs text-fg-muted">
              {{ t('backupBot.linkedAt', { date: formatDateTime(r.linkedAt) }) }}
            </p>
          </div>
          <BaseButton
            variant="danger"
            size="sm"
            :aria-label="`${t('backupBot.unlink')}: ${r.fullName || r.username}`"
            data-testid="backup-unlink"
            @click="unlink(r.userId, r.fullName || r.username)"
          >
            {{ t('backupBot.unlink') }}
          </BaseButton>
        </li>
      </ul>
    </section>

    <section class="py-3.5" data-testid="backup-latest">
      <h3 class="text-sm font-medium text-fg">{{ t('backupBot.latestTitle') }}</h3>
      <p v-if="!latest" class="mt-1 text-sm text-fg-muted">{{ t('backupBot.latestNone') }}</p>
      <template v-else>
        <p class="mt-1 break-all font-mono text-sm text-fg">{{ latest.name }}</p>
        <p class="text-xs text-fg-muted">
          {{
            t('backupBot.latestMeta', { size: mb(latest.size), age: Math.round(latest.ageHours) })
          }}
        </p>
        <p
          v-if="latest.stale"
          role="alert"
          class="mt-2 flex items-start gap-2 rounded-lg bg-danger-soft p-3 text-sm text-danger"
          data-testid="backup-stale"
        >
          <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {{ t('backupBot.stale', { age: Math.round(latest.ageHours) }) }}
        </p>
      </template>
      <div class="mt-3">
        <BaseButton
          :loading="sending"
          :disabled="!cfg.configured"
          data-testid="backup-send-now"
          @click="sendNow"
        >
          <Send class="h-4 w-4" aria-hidden="true" />
          {{ t('backupBot.sendNow') }}
        </BaseButton>
      </div>
    </section>

    <section class="py-3.5" data-testid="backup-decrypt">
      <h3 class="text-sm font-medium text-fg">{{ t('backupBot.decrypt.title') }}</h3>
      <p class="mt-1 text-xs leading-5 text-fg-muted">{{ t('backupBot.decrypt.sectionHint') }}</p>
      <div class="mt-3">
        <BaseButton
          variant="secondary"
          data-testid="backup-decrypt-open"
          @click="decryptDialog = true"
        >
          <LockOpen class="h-4 w-4" aria-hidden="true" />
          {{ t('backupBot.decrypt.open') }}
        </BaseButton>
      </div>
    </section>

    <section class="py-3.5" data-testid="backup-history">
      <p v-if="historyLoaded && !history.length" class="text-sm text-fg-muted">
        <span class="font-medium text-fg">{{ t('backupBot.historyTitle') }}</span>
        · {{ t('backupBot.historyEmpty') }}
      </p>
      <button
        v-else-if="history.length"
        type="button"
        class="flex w-full items-center justify-between gap-2 rounded-lg text-left hover:bg-surface-muted"
        :aria-expanded="historyOpen"
        aria-controls="backup-history-panel"
        data-testid="backup-history-toggle"
        @click="historyOpen = !historyOpen"
      >
        <span class="min-w-0 text-sm font-medium text-fg">
          {{ t('backupBot.historyTitle') }} ·
          {{ t('backupBot.historyCount', { n: history.length }) }}
        </span>
        <span class="flex shrink-0 items-center gap-2 text-xs text-fg-muted">
          <span class="hidden sm:inline" data-testid="backup-history-last">
            {{ t('backupBot.historyLast', { date: formatDateTime(history[0]!.startedAt) }) }}
          </span>
          <BaseBadge :tone="statusTone(history[0]!.status)">{{
            t(`backupBot.status.${history[0]!.status}`)
          }}</BaseBadge>
          <ChevronDown
            class="h-4 w-4 transition-transform"
            :class="historyOpen ? 'rotate-180' : ''"
            aria-hidden="true"
          />
        </span>
      </button>

      <div v-if="history.length" v-show="historyOpen" id="backup-history-panel" class="mt-3">
        <div
          class="inline-flex rounded-lg border border-border p-0.5"
          role="group"
          :aria-label="t('backupBot.filter.label')"
        >
          <button
            v-for="f in ['all', 'errors'] as const"
            :key="f"
            type="button"
            class="rounded-md px-3 py-1 text-xs font-medium"
            :class="
              historyFilter === f ? 'bg-primary-600 text-white' : 'text-fg-muted hover:text-fg'
            "
            :aria-pressed="historyFilter === f"
            :data-testid="`backup-filter-${f}`"
            @click="setFilter(f)"
          >
            {{ t(`backupBot.filter.${f}`) }}
          </button>
        </div>
        <p
          v-if="!filtered.length"
          class="mt-3 text-sm text-fg-muted"
          data-testid="backup-history-filter-empty"
        >
          {{ t('backupBot.filter.empty') }}
        </p>
        <div v-else class="mt-2 overflow-x-auto">
          <table class="w-full min-w-[40rem] text-left text-xs">
            <thead class="text-fg-muted">
              <tr>
                <th class="py-1.5 pr-3 font-medium">{{ t('backupBot.col.time') }}</th>
                <th class="py-1.5 pr-3 font-medium">{{ t('backupBot.col.file') }}</th>
                <th class="py-1.5 pr-3 font-medium">{{ t('backupBot.col.kind') }}</th>
                <th class="py-1.5 pr-3 font-medium">{{ t('backupBot.col.status') }}</th>
                <th class="py-1.5 pr-3 font-medium">{{ t('backupBot.col.size') }}</th>
                <th class="py-1.5 pr-3 font-medium">{{ t('backupBot.col.parts') }}</th>
                <th class="py-1.5 font-medium">{{ t('backupBot.col.error') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              <tr v-for="d in visible" :key="d.id" data-testid="backup-delivery">
                <td class="whitespace-nowrap py-2 pr-3">{{ formatDateTime(d.startedAt) }}</td>
                <td class="py-2 pr-3">
                  <span class="break-all font-mono">{{ d.fileName }}</span>
                  <button
                    v-if="d.sha256"
                    type="button"
                    class="mt-0.5 flex items-center gap-1 font-mono text-fg-muted hover:text-fg"
                    :title="d.sha256"
                    :aria-label="t('backupBot.copySha')"
                    data-testid="backup-sha"
                    @click="copySha(d.sha256)"
                  >
                    {{ d.sha256.slice(0, 8) }}…{{ d.sha256.slice(-4) }}
                    <Copy class="h-3 w-3" aria-hidden="true" />
                  </button>
                </td>
                <td class="whitespace-nowrap py-2 pr-3">{{ t(`backupBot.kind.${d.kind}`) }}</td>
                <td class="py-2 pr-3">
                  <BaseBadge :tone="statusTone(d.status)">{{
                    t(`backupBot.status.${d.status}`)
                  }}</BaseBadge>
                </td>
                <td class="whitespace-nowrap py-2 pr-3">{{ size(d) }}</td>
                <td class="py-2 pr-3">{{ d.parts }}</td>
                <td class="break-words py-2 text-danger">{{ d.error ?? '' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="filtered.length > visible.length" class="mt-2">
          <BaseButton
            variant="secondary"
            size="sm"
            data-testid="backup-history-more"
            @click="shown += PAGE"
          >
            {{ t('backupBot.historyMore', { n: PAGE }) }}
          </BaseButton>
        </div>
      </div>
    </section>

    <BackupKeyDialog
      :open="keyDialog"
      :has-key="!!cfg.publicKey"
      @close="keyDialog = false"
      @installed="onKeyInstalled"
    />
    <BackupDecryptDialog :open="decryptDialog" @close="decryptDialog = false" />
  </div>
</template>
