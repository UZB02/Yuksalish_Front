<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { examsApi } from '@/api/exams.api'
import type { ExamSessionItem } from '@/api/types'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import type { SelectOption } from '@/components/ui/BaseSelect.vue'
import { formatDateTimeTashkent } from '@/utils/format'

/** Test kuniga kirish imtihoni (`admission`) sessiyasini bog'lash: faqat nomzod qo'shish mumkin holatlar tanlanadi */
const props = defineProps<{
  open: boolean
  current: string | null
  loading?: boolean
}>()
const emit = defineEmits<{ close: []; confirm: [sessionId: string | null] }>()

const ADDABLE = ['draft', 'scheduled', 'open']
const { t } = useI18n()
const sessions = ref<ExamSessionItem[]>([])
const loadingList = ref(false)
const failed = ref(false)
const selected = ref('')

watch(
  () => props.open,
  async (o) => {
    if (!o) return
    selected.value = props.current ?? ''
    failed.value = false
    loadingList.value = true
    try {
      sessions.value = (await examsApi.listSessions({ type: 'admission', limit: 50 })).items
    } catch {
      sessions.value = []
      failed.value = true
    } finally {
      loadingList.value = false
    }
  },
  { immediate: true },
)

const options = computed<SelectOption[]>(() => [
  { value: '', label: t('leads.events.exam.pick') },
  ...sessions.value.map((s) => {
    const ok = ADDABLE.includes(s.status)
    return {
      value: s.id,
      label: `${s.title} · ${formatDateTimeTashkent(s.scheduledStart)}${ok ? '' : ` · ${t('leads.events.exam.notUsable')}`}`,
      disabled: !ok,
    }
  }),
])
</script>

<template>
  <BaseModal :open="open" :title="t('leads.events.exam.linkTitle')" @close="emit('close')">
    <div class="space-y-3">
      <p class="text-[13px] text-fg-muted">{{ t('leads.events.exam.linkHint') }}</p>
      <p v-if="failed" class="text-sm text-danger" role="alert" data-testid="exam-list-error">
        {{ t('leads.events.exam.listError') }}
      </p>
      <p
        v-else-if="!loadingList && sessions.length === 0"
        class="rounded-lg bg-surface-muted px-3 py-2 text-sm text-fg-muted"
        data-testid="exam-list-empty"
      >
        {{ t('leads.events.exam.noSessions') }}
      </p>
      <BaseSelect
        v-else
        v-model="selected"
        :label="t('leads.events.exam.session')"
        :options="options"
        data-testid="exam-session-select"
      />
    </div>
    <template #footer>
      <BaseButton
        v-if="current"
        variant="ghost"
        :disabled="loading"
        data-testid="exam-unlink"
        @click="emit('confirm', null)"
      >
        {{ t('leads.events.exam.unlink') }}
      </BaseButton>
      <BaseButton variant="secondary" :disabled="loading" @click="emit('close')">{{
        t('common.cancel')
      }}</BaseButton>
      <BaseButton
        :disabled="!selected || selected === current"
        :loading="loading"
        data-testid="exam-link-save"
        @click="emit('confirm', selected)"
      >
        {{ t('common.save') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
