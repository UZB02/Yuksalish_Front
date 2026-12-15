<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Copy, Send, TriangleAlert } from 'lucide-vue-next'
import { leadsApi } from '@/api/leads.api'
import type { LeadMessagePreview } from '@/api/leads.api'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import type { SelectOption } from '@/components/ui/BaseSelect.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { useToast } from '@/composables/useToast'
import { errorMessage } from '@/utils/errors'
import { copyText } from '@/utils/publicUrl'

/**
 * Lidga xabar: shablon tanlanadi, server o'zgaruvchilarni to'ldiradi, xodim matnni tahrirlaydi va
 * nusxalaydi yoki Telegramda ochadi. Avtomatik yuborilmaydi; har bir harakat faoliyatga yoziladi.
 */
const props = defineProps<{
  open: boolean
  leadId: string
  leadName: string
  templates: { key: string; title: string }[]
}>()
const emit = defineEmits<{ close: []; sent: [] }>()

const { t } = useI18n()
const toast = useToast()

const templateKey = ref('')
const preview = ref<LeadMessagePreview | null>(null)
const text = ref('')
const loading = ref(false)
const loadError = ref('')
const busy = ref<'copy' | 'telegram' | null>(null)
let token = 0

const options = computed<SelectOption[]>(() =>
  props.templates.map((x) => ({ value: x.key, label: x.title })),
)

async function load(key: string) {
  const mine = ++token
  preview.value = null
  loadError.value = ''
  if (!key) return
  loading.value = true
  try {
    const res = await leadsApi.messagePreview(props.leadId, key)
    if (mine !== token) return
    preview.value = res
    text.value = res.text
  } catch (e) {
    if (mine !== token) return
    loadError.value = errorMessage(e, t)
  } finally {
    if (mine === token) loading.value = false
  }
}

watch(
  () => props.open,
  (o) => {
    if (!o) {
      token++
      return
    }
    templateKey.value = props.templates[0]?.key ?? ''
    text.value = ''
    void load(templateKey.value)
  },
  { immediate: true },
)

function pick(key: string) {
  templateKey.value = key
  void load(key)
}

async function logSent(channel: 'copy' | 'telegram') {
  try {
    await leadsApi.messageSent(props.leadId, { template: templateKey.value, channel })
    emit('sent')
  } catch (e) {
    toast.error(errorMessage(e, t))
  }
}

async function copy() {
  if (!text.value.trim() || busy.value) return
  busy.value = 'copy'
  try {
    if (!(await copyText(text.value))) {
      toast.error(t('leads.message.copyFailed'))
      return
    }
    toast.success(t('leads.message.copied'))
    await logSent('copy')
  } finally {
    busy.value = null
  }
}

async function openTelegram() {
  const url = preview.value?.telegramUrl
  if (!url || busy.value) return
  // t.me havolasi matnni to'ldirmaydi: matn oldin nusxalanadi (bosish faolligi bilan), keyin oyna ochiladi
  const copied = copyText(text.value)
  // Oyna bosish bilan bir vaqtda ochiladi (brauzer bloklamasin)
  window.open(url, '_blank', 'noopener,noreferrer')
  busy.value = 'telegram'
  try {
    if (await copied) toast.success(t('leads.message.copiedPaste'))
    await logSent('telegram')
  } finally {
    busy.value = null
  }
}

const ready = computed(() => !!preview.value && !loading.value)
const missingText = computed(() => (preview.value?.missing ?? []).map((v) => `{${v}}`).join(', '))
</script>

<template>
  <BaseModal
    :open="open"
    :title="t('leads.message.title')"
    :description="leadName"
    size="md"
    @close="emit('close')"
  >
    <div class="space-y-4" data-testid="message-modal">
      <p v-if="!templates.length" class="text-sm text-fg-muted" data-testid="message-no-templates">
        {{ t('leads.message.noTemplates') }}
      </p>
      <template v-else>
        <BaseSelect
          :model-value="templateKey"
          :label="t('leads.message.template')"
          :options="options"
          data-testid="message-template"
          @update:model-value="pick"
        />
        <div v-if="loading" class="space-y-2" aria-busy="true">
          <Skeleton class="h-4 w-full" />
          <Skeleton class="h-24 w-full" />
        </div>
        <p
          v-else-if="loadError"
          class="rounded-lg bg-danger-soft p-3 text-sm text-danger"
          role="alert"
        >
          {{ loadError }}
        </p>
        <template v-else-if="preview">
          <div
            v-if="preview.missing.length"
            class="flex items-start gap-2 rounded-lg bg-warning-soft p-3 text-[13px] text-warning"
            role="status"
            data-testid="message-missing"
          >
            <TriangleAlert class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{{ t('leads.message.missing', { vars: missingText }) }}</span>
          </div>
          <div>
            <label for="lead-message-text" class="mb-1.5 block text-sm font-medium text-fg">
              {{ t('leads.message.text') }}
            </label>
            <textarea
              id="lead-message-text"
              v-model="text"
              rows="7"
              class="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm leading-6 text-fg transition-colors focus:border-primary-500"
              data-testid="message-text"
            />
            <p class="mt-1 text-[13px] text-fg-muted">{{ t('leads.message.hint') }}</p>
          </div>
          <p
            v-if="!preview.telegramUrl"
            class="text-[13px] text-fg-muted"
            data-testid="message-no-telegram"
          >
            {{ t('leads.message.noTelegram') }}
          </p>
        </template>
      </template>
    </div>
    <template #footer>
      <BaseButton variant="secondary" @click="emit('close')">{{ t('common.close') }}</BaseButton>
      <BaseButton
        variant="secondary"
        :disabled="!ready || !preview?.telegramUrl || !text.trim() || busy !== null"
        :loading="busy === 'telegram'"
        data-testid="message-telegram"
        @click="openTelegram"
      >
        <Send class="h-4 w-4" aria-hidden="true" />{{ t('leads.message.telegram') }}
      </BaseButton>
      <BaseButton
        :disabled="!ready || !text.trim() || busy !== null"
        :loading="busy === 'copy'"
        data-testid="message-copy"
        @click="copy"
      >
        <Copy class="h-4 w-4" aria-hidden="true" />{{ t('leads.message.copy') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
