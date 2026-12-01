<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { AlertTriangle, Printer } from 'lucide-vue-next'
import { parentsApi } from '@/api/parents.api'
import type { ClassInvites } from '@/api/types'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseCheckbox from '@/components/ui/BaseCheckbox.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { useConfirm } from '@/composables/useConfirm'
import { useSchoolName } from '@/composables/useSchoolName'
import { useToast } from '@/composables/useToast'
import { detailedErrorMessage } from '@/utils/errors'
import { formatDate } from '@/utils/format'
import { printInviteSheet } from '@/utils/parents'
import InviteCardsSheet from './InviteCardsSheet.vue'

const props = defineProps<{ open: boolean; classId: string; className: string }>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const toast = useToast()
const { confirm } = useConfirm()
const schoolName = useSchoolName()

const skipLinked = ref(true)
const loading = ref(false)
const result = ref<ClassInvites | null>(null)
/** Varaq chop etilganmi: yopishda ogohlantirish kerakmi */
const printed = ref(false)

watch(
  () => props.open,
  (o) => {
    if (!o) return
    skipLinked.value = true
    result.value = null
    printed.value = false
  },
)

const cards = computed(() =>
  (result.value?.items ?? []).map((i) => ({
    fullName: i.fullName,
    className: i.className,
    code: i.code,
    expiresAt: i.expiresAt,
  })),
)

async function generate() {
  const ok = await confirm({
    title: t('parents.classInvites.confirmTitle'),
    message: t('parents.classInvites.confirmText'),
    confirmText: t('parents.classInvites.confirm'),
    variant: 'danger',
  })
  if (!ok) return
  loading.value = true
  try {
    result.value = await parentsApi.inviteClass(props.classId, { skipLinked: skipLinked.value })
  } catch (e) {
    toast.error(detailedErrorMessage(e, t))
  } finally {
    loading.value = false
  }
}

function print() {
  printed.value = true
  printInviteSheet()
}

async function requestClose() {
  if (result.value && result.value.count > 0 && !printed.value) {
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
    :open="open"
    :title="t('parents.classInvites.modalTitle', { name: className })"
    size="lg"
    persistent
    @close="requestClose"
  >
    <div v-if="!result" class="space-y-4">
      <p class="text-sm text-fg-muted">{{ t('parents.classInvites.text') }}</p>
      <BaseCheckbox
        v-model="skipLinked"
        :label="t('parents.classInvites.skipLinked')"
        data-testid="class-invites-skip"
      />
    </div>
    <div v-else class="space-y-4" data-testid="class-invites-result">
      <h3 class="text-sm font-semibold text-fg">
        {{ t('parents.classInvites.resultTitle', { n: result.count }) }}
      </h3>
      <p v-if="result.count === 0" class="text-sm text-fg-muted">
        {{ t('parents.classInvites.resultEmpty') }}
      </p>
      <template v-else>
        <div
          class="flex items-start gap-2 rounded-lg bg-warning-soft px-3 py-2.5 text-sm text-warning"
          role="alert"
          data-testid="class-invites-once-warning"
        >
          <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{{ t('parents.classInvites.onceWarning') }}</p>
        </div>
        <ul class="divide-y divide-border rounded-lg border border-border">
          <li
            v-for="i in result.items"
            :key="i.studentId"
            class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-3 py-2 text-sm"
            data-testid="class-invite-row"
          >
            <span class="min-w-0 break-words font-medium text-fg">{{ i.fullName }}</span>
            <span class="flex items-baseline gap-3">
              <span class="font-mono font-semibold tracking-wider text-fg">{{ i.code }}</span>
              <span class="text-xs text-fg-muted">{{ formatDate(i.expiresAt) }}</span>
            </span>
          </li>
        </ul>
      </template>
    </div>
    <template #footer>
      <template v-if="!result">
        <BaseButton variant="secondary" @click="requestClose">{{ t('common.cancel') }}</BaseButton>
        <BaseButton :loading="loading" data-testid="class-invites-generate" @click="generate">
          {{ t('parents.classInvites.button') }}
        </BaseButton>
      </template>
      <template v-else>
        <BaseButton
          v-if="result.count > 0"
          variant="secondary"
          data-testid="class-invites-print"
          @click="print"
        >
          <Printer class="h-4 w-4" aria-hidden="true" /> {{ t('parents.classInvites.printSheet') }}
        </BaseButton>
        <BaseButton data-testid="class-invites-done" @click="requestClose">
          {{ t('parents.classInvites.done') }}
        </BaseButton>
      </template>
    </template>
  </BaseModal>
  <InviteCardsSheet
    v-if="open && result"
    :cards="cards"
    :school-name="schoolName"
    :title="t('parents.card.sheetTitle', { school: schoolName, class: className })"
  />
</template>
