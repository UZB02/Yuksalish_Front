<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { AlertTriangle, Copy, Printer } from 'lucide-vue-next'
import type { StudentInvite } from '@/api/types'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { useConfirm } from '@/composables/useConfirm'
import { useSchoolName } from '@/composables/useSchoolName'
import { useToast } from '@/composables/useToast'
import { formatDate } from '@/utils/format'
import { copyText, PARENT_PORTAL_HOST, printInviteSheet } from '@/utils/parents'
import InviteCardsSheet from './InviteCardsSheet.vue'

const props = defineProps<{
  open: boolean
  /** Yangi yaratilgan kod: faqat shu oynada bir marta ko'rsatiladi */
  invite: StudentInvite | null
  className?: string
}>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const toast = useToast()
const { confirm } = useConfirm()
const schoolName = useSchoolName()
/** Nusxa olingan yoki chop etilgan bo'lsa, yopishda qayta so'ralmaydi */
const saved = ref(false)

watch(
  () => props.open,
  (o) => {
    if (o) saved.value = false
  },
)

const cards = computed(() =>
  props.invite
    ? [
        {
          fullName: props.invite.fullName,
          className: props.className ?? '',
          code: props.invite.code,
          expiresAt: props.invite.expiresAt,
        },
      ]
    : [],
)

async function copy() {
  if (!props.invite) return
  if (await copyText(props.invite.code)) {
    saved.value = true
    toast.success(t('parents.toasts.copied'))
  } else {
    toast.error(t('parents.toasts.copyFailed'))
  }
}
function print() {
  saved.value = true
  printInviteSheet()
}
async function requestClose() {
  if (!saved.value) {
    const ok = await confirm({
      title: t('parents.invite.closeConfirmTitle'),
      message: t('parents.invite.closeConfirmText'),
      confirmText: t('parents.invite.closeConfirm'),
      variant: 'danger',
    })
    if (!ok) return
  }
  emit('close')
}
</script>

<template>
  <BaseModal
    :open="open && !!invite"
    :title="t('parents.invite.title')"
    :description="invite ? t('parents.invite.forStudent', { name: invite.fullName }) : ''"
    persistent
    @close="requestClose"
  >
    <div v-if="invite" class="space-y-4">
      <div
        class="rounded-xl border border-border bg-surface-muted px-4 py-5 text-center"
        data-testid="invite-code-box"
      >
        <p class="text-xs font-medium uppercase tracking-wider text-fg-muted">
          {{ t('parents.invite.code') }}
        </p>
        <p
          class="mt-1 select-all break-all font-mono text-3xl font-bold tracking-widest text-fg"
          data-testid="invite-code"
        >
          {{ invite.code }}
        </p>
        <p class="mt-2 text-sm text-fg-muted">
          {{ t('parents.invite.expires', { date: formatDate(invite.expiresAt) }) }}
        </p>
      </div>
      <div class="flex flex-wrap gap-2">
        <BaseButton variant="secondary" data-testid="invite-copy" @click="copy">
          <Copy class="h-4 w-4" aria-hidden="true" /> {{ t('parents.invite.copy') }}
        </BaseButton>
        <BaseButton variant="secondary" data-testid="invite-print" @click="print">
          <Printer class="h-4 w-4" aria-hidden="true" /> {{ t('parents.invite.print') }}
        </BaseButton>
      </div>
      <div
        class="flex items-start gap-2 rounded-lg bg-warning-soft px-3 py-2.5 text-sm text-warning"
        role="alert"
        data-testid="invite-once-warning"
      >
        <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p>{{ t('parents.invite.onceWarning') }}</p>
      </div>
      <p class="text-sm text-fg-muted">
        {{ t('parents.invite.howTo', { host: PARENT_PORTAL_HOST }) }}
      </p>
    </div>
    <template #footer>
      <BaseButton data-testid="invite-close" @click="requestClose">
        {{ t('parents.invite.close') }}
      </BaseButton>
    </template>
  </BaseModal>
  <InviteCardsSheet
    v-if="open"
    :cards="cards"
    :school-name="schoolName"
    :title="t('parents.card.sheetTitle', { school: schoolName, class: className ?? '' })"
  />
</template>
