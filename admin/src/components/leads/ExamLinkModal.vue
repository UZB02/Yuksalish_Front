<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { examsApi } from '@/api/exams.api'
import type { ExamCandidate } from '@/api/types'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { useDebounce } from '@/composables/useDebounce'

/** "Imtihonga yozish": lid ma'lumotidan yangi nomzod yaratish yoki mavjud nomzodni bog'lash */
const props = defineProps<{ open: boolean; leadName: string; loading?: boolean }>()
const emit = defineEmits<{ close: []; confirm: [candidateId: string | undefined] }>()

const { t } = useI18n()
const mode = ref<'new' | 'existing'>('new')
const q = ref('')
const qDebounced = useDebounce(q, 300)
const items = ref<ExamCandidate[]>([])
const selected = ref('')
const searching = ref(false)
const failed = ref(false)

watch(
  () => props.open,
  (o) => {
    if (!o) return
    mode.value = 'new'
    q.value = ''
    selected.value = ''
    items.value = []
    failed.value = false
  },
)

async function search() {
  searching.value = true
  failed.value = false
  try {
    items.value = (
      await examsApi.listCandidates({ q: qDebounced.value.trim() || undefined, limit: 20 })
    ).items
  } catch {
    items.value = []
    failed.value = true
  } finally {
    searching.value = false
  }
}
watch([mode, qDebounced], () => {
  if (props.open && mode.value === 'existing') void search()
})

function submit() {
  if (mode.value === 'existing' && !selected.value) return
  emit('confirm', mode.value === 'existing' ? selected.value : undefined)
}
</script>

<template>
  <BaseModal
    :open="open"
    :title="t('leads.exam.modalTitle')"
    :description="leadName"
    size="sm"
    @close="emit('close')"
  >
    <form id="exam-link-form" class="space-y-3" novalidate @submit.prevent="submit">
      <div class="space-y-1.5" role="radiogroup" :aria-label="t('leads.exam.modalTitle')">
        <label
          class="flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 text-sm"
          :class="
            mode === 'new'
              ? 'border-primary-500 bg-primary-50 text-primary-700'
              : 'border-border text-fg'
          "
        >
          <input
            v-model="mode"
            type="radio"
            value="new"
            class="mt-0.5 accent-primary-600"
            data-testid="mode-new"
          />
          <span>
            <b class="block font-medium">{{ t('leads.exam.createNew') }}</b>
            <span class="text-[13px] text-fg-muted">{{ t('leads.exam.createNewHint') }}</span>
          </span>
        </label>
        <label
          class="flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 text-sm"
          :class="
            mode === 'existing'
              ? 'border-primary-500 bg-primary-50 text-primary-700'
              : 'border-border text-fg'
          "
        >
          <input
            v-model="mode"
            type="radio"
            value="existing"
            class="mt-0.5 accent-primary-600"
            data-testid="mode-existing"
          />
          <span
            ><b class="block font-medium">{{ t('leads.exam.pickExisting') }}</b></span
          >
        </label>
      </div>
      <template v-if="mode === 'existing'">
        <input
          v-model="q"
          type="search"
          :placeholder="t('leads.exam.search')"
          :aria-label="t('leads.exam.search')"
          class="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-fg focus:border-primary-500"
        />
        <ul
          class="max-h-56 space-y-1 overflow-y-auto"
          role="radiogroup"
          data-testid="candidate-list"
        >
          <li v-for="c in items" :key="c.id">
            <label
              class="flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm"
              :class="
                selected === c.id
                  ? 'border-primary-500 bg-primary-50'
                  : 'border-border hover:bg-surface-muted'
              "
            >
              <input v-model="selected" type="radio" :value="c.id" class="accent-primary-600" />
              <span class="min-w-0 flex-1 truncate text-fg">{{ c.fullName }}</span>
              <span v-if="c.targetGrade" class="text-[13px] text-fg-muted">{{
                t('leads.grade', { n: c.targetGrade })
              }}</span>
            </label>
          </li>
        </ul>
        <p v-if="failed" class="text-[13px] text-danger" role="alert">
          {{ t('leads.exam.searchFailed') }}
        </p>
        <p v-else-if="!searching && !items.length" class="text-[13px] text-fg-muted">
          {{ t('leads.exam.noCandidates') }}
        </p>
      </template>
    </form>
    <template #footer>
      <BaseButton variant="secondary" :disabled="loading" @click="emit('close')">
        {{ t('common.cancel') }}
      </BaseButton>
      <BaseButton
        type="submit"
        form="exam-link-form"
        :loading="loading"
        :disabled="mode === 'existing' && !selected"
        data-testid="exam-confirm"
      >
        {{ mode === 'new' ? t('leads.exam.create') : t('leads.exam.link') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
