<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { TriangleAlert } from 'lucide-vue-next'
import { leadsApi } from '@/api/leads.api'
import type { LeadDetail } from '@/api/leads.api'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { isOpenStage, leadErrorMessage } from '@/utils/leads'

const props = defineProps<{
  open: boolean
  lead: Pick<LeadDetail, 'id' | 'childFullName' | 'stage'>
}>()
const emit = defineEmits<{ close: []; done: [lead: LeadDetail] }>()

const { t } = useI18n()
const typed = ref('')
const saving = ref(false)
const error = ref('')

/** Bo'shliq, harf registri va apostrof turlari farqi hisobga olinmaydi */
const norm = (s: string) =>
  s
    .trim()
    .replace(/[’ʻʼ`‘]/g, "'")
    .replace(/\s+/g, ' ')
    .toLowerCase()
const matches = computed(
  () => typed.value.trim() !== '' && norm(typed.value) === norm(props.lead.childFullName),
)
const willReject = computed(() => isOpenStage(props.lead.stage))
const REMOVED = ['name', 'phones', 'parent', 'birth', 'school', 'notes', 'texts'] as const
const KEPT = ['stage', 'source', 'dates', 'links'] as const

watch(
  () => props.open,
  (o) => {
    if (o) {
      typed.value = ''
      error.value = ''
      saving.value = false
    }
  },
)

async function submit() {
  if (!matches.value || saving.value) return
  saving.value = true
  error.value = ''
  try {
    const updated = await leadsApi.purge(props.lead.id, typed.value.trim())
    emit('done', updated)
  } catch (e) {
    error.value = leadErrorMessage(e, t)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <BaseModal
    :open="open"
    :title="t('leads.purge.title')"
    :description="lead.childFullName"
    size="md"
    persistent
    @close="emit('close')"
  >
    <form id="purge-form" class="space-y-4" @submit.prevent="submit">
      <p
        class="flex items-start gap-2 rounded-lg bg-danger-soft px-3 py-2 text-sm font-medium text-danger"
        role="alert"
      >
        <TriangleAlert class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        {{ t('leads.purge.irreversible') }}
      </p>
      <p
        v-if="willReject"
        class="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning"
        data-testid="purge-open-warning"
      >
        {{ t('leads.purge.openWarning') }}
      </p>
      <div class="grid gap-3 sm:grid-cols-2">
        <section>
          <h3 class="mb-1 text-sm font-semibold text-fg">{{ t('leads.purge.removedTitle') }}</h3>
          <ul class="list-inside list-disc space-y-0.5 text-sm text-fg" data-testid="purge-removed">
            <li v-for="k in REMOVED" :key="k">{{ t(`leads.purge.removed.${k}`) }}</li>
          </ul>
        </section>
        <section>
          <h3 class="mb-1 text-sm font-semibold text-fg">{{ t('leads.purge.keptTitle') }}</h3>
          <ul
            class="list-inside list-disc space-y-0.5 text-sm text-fg-muted"
            data-testid="purge-kept"
          >
            <li v-for="k in KEPT" :key="k">{{ t(`leads.purge.kept.${k}`) }}</li>
          </ul>
        </section>
      </div>
      <p class="text-[13px] text-fg-muted">{{ t('leads.purge.backupNote') }}</p>
      <div>
        <label for="purge-name" class="mb-1.5 block text-sm font-medium text-fg">
          {{ t('leads.purge.typeName', { name: lead.childFullName }) }}
        </label>
        <input
          id="purge-name"
          v-model="typed"
          type="text"
          autocomplete="off"
          maxlength="100"
          class="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-fg placeholder:text-fg-muted/70 focus:border-danger"
          data-testid="purge-name"
        />
      </div>
      <p v-if="error" class="text-sm text-danger" role="alert" data-testid="purge-error">
        {{ error }}
      </p>
    </form>
    <template #footer>
      <BaseButton variant="secondary" :disabled="saving" @click="emit('close')">
        {{ t('common.cancel') }}
      </BaseButton>
      <BaseButton
        type="submit"
        form="purge-form"
        variant="danger"
        :disabled="!matches"
        :loading="saving"
        data-testid="purge-submit"
      >
        {{ t('leads.purge.submit') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
