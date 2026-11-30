<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Info } from 'lucide-vue-next'
import type { QuestionSharing } from '@/api/types'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import SharingControl from './SharingControl.vue'

/**
 * Bitta savol, tanlangan savollar yoki butun mavzuni ulashish oynasi. Faqat qiymatni tanlaydi;
 * so'rovni yuborish (va tasdiqlash) ota sahifada.
 */
const props = defineProps<{
  open: boolean
  /** 'one' | 'many' | 'topic' */
  target: 'one' | 'many' | 'topic'
  count?: number
  subjectId: string
  /** Bitta savolda hozirgi ulashish; boshqa hollarda bo'sh */
  initial?: QuestionSharing | null
  busy?: boolean
}>()
const emit = defineEmits<{ close: []; submit: [value: QuestionSharing] }>()
const { t } = useI18n()

const value = ref<QuestionSharing>({ mode: 'subject', userIds: [] })
watch(
  () => props.open,
  (on) => {
    if (!on) return
    value.value = props.initial
      ? { mode: props.initial.mode, userIds: [...props.initial.userIds] }
      : { mode: 'subject', userIds: [] }
  },
  { immediate: true },
)

const title = computed(() =>
  props.target === 'topic'
    ? t('exams.sharing.shareTopic')
    : props.target === 'many'
      ? t('exams.sharing.titleMany', { n: props.count ?? 0 })
      : t('exams.sharing.titleOne'),
)
const usersEmpty = computed(() => value.value.mode === 'users' && !value.value.userIds.length)
</script>

<template>
  <BaseModal :open="open" :title="title" size="lg" persistent @close="emit('close')">
    <div class="space-y-3" data-testid="share-modal">
      <SharingControl v-model="value" :subject-id="subjectId" />
      <div
        v-if="value.mode !== 'private'"
        class="flex gap-2 rounded-lg bg-warning-soft p-2.5 text-sm text-fg"
        role="note"
        data-testid="share-warning"
      >
        <Info class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span class="min-w-0 break-words">{{ t('exams.sharing.warning') }}</span>
      </div>
      <p class="text-xs text-fg-muted">
        {{ t('exams.sharing.archivedNote') }}
        <template v-if="target === 'topic'"> {{ t('exams.sharing.topicNote') }}</template>
      </p>
      <p v-if="usersEmpty" class="text-xs text-danger" role="alert">
        {{ t('exams.sharing.usersEmpty') }}
      </p>
    </div>
    <template #footer>
      <BaseButton variant="secondary" @click="emit('close')">{{ t('common.cancel') }}</BaseButton>
      <BaseButton
        :disabled="usersEmpty"
        :loading="busy"
        data-testid="share-submit"
        @click="emit('submit', value)"
      >
        {{ t('exams.sharing.apply') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
