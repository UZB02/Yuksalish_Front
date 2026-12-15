<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Trash2 } from 'lucide-vue-next'
import { leadReportsApi, type SourceCost } from '@/api/leadReports.api'
import { LEAD_SOURCES, type LeadSource } from '@/api/leads.api'
import MoneyInput from '@/components/finance/MoneyInput.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseSelect, { type SelectOption } from '@/components/ui/BaseSelect.vue'
import { useConfirm } from '@/composables/useConfirm'
import { useToast } from '@/composables/useToast'
import { detailedErrorMessage } from '@/utils/errors'
import { formatSom, validateSom } from '@/utils/money'
import { todayTashkent } from '@/utils/scoring'

/** Reklama xarajati: manba + oy bo'yicha upsert; oxirgi 12 oy yozuvlari, o'chirish. */
const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: []; changed: [] }>()

/** Bitta yozuv uchun yuqori chegara (so'm) */
const MAX_COST = 1_000_000_000
const { t } = useI18n()
const toast = useToast()
const { confirm } = useConfirm()

const source = ref<LeadSource>('instagram')
const period = ref(todayTashkent().slice(0, 7))
const amount = ref<number | null>(null)
const note = ref('')
const submitted = ref(false)
const saving = ref(false)
const items = ref<SourceCost[]>([])
const loading = ref(false)
const listError = ref('')

const sourceOptions = computed<SelectOption[]>(() =>
  LEAD_SOURCES.map((s) => ({ value: s, label: t(`leads.sources.${s}`) })),
)
const periodValid = computed(() => /^\d{4}-(0[1-9]|1[0-2])$/.test(period.value))
const amountError = computed(() => {
  const e = validateSom(amount.value, MAX_COST)
  if (!e) return undefined
  return e === 'max'
    ? t('leads.report.cost.errMax', { max: formatSom(MAX_COST) })
    : t('leads.report.cost.errAmount')
})

async function loadList() {
  loading.value = true
  listError.value = ''
  try {
    items.value = await leadReportsApi.costs()
  } catch (e) {
    items.value = []
    listError.value = detailedErrorMessage(e, t)
  } finally {
    loading.value = false
  }
}

watch(
  () => props.open,
  (o) => {
    if (!o) return
    source.value = 'instagram'
    period.value = todayTashkent().slice(0, 7)
    amount.value = null
    note.value = ''
    submitted.value = false
    void loadList()
  },
  { immediate: true },
)

async function save() {
  submitted.value = true
  if (!periodValid.value || amountError.value || amount.value === null) return
  saving.value = true
  try {
    await leadReportsApi.saveCost({
      source: source.value,
      period: period.value,
      amount: amount.value,
      note: note.value.trim(),
    })
    toast.success(t('leads.report.cost.saved'))
    amount.value = null
    note.value = ''
    submitted.value = false
    emit('changed')
    await loadList()
  } catch (e) {
    toast.error(detailedErrorMessage(e, t))
  } finally {
    saving.value = false
  }
}

/** Mavjud yozuvni tahrirlash: forma to'ldiriladi, saqlash shu manba+oyni almashtiradi (upsert) */
function edit(c: SourceCost) {
  source.value = c.source
  period.value = c.period
  amount.value = c.amount
  note.value = c.note
  submitted.value = false
}

async function remove(c: SourceCost) {
  const ok = await confirm({
    title: t('leads.report.cost.deleteTitle'),
    message: t('leads.report.cost.deleteMsg', {
      source: t(`leads.sources.${c.source}`),
      period: c.period,
      amount: formatSom(c.amount),
    }),
    confirmText: t('common.delete'),
    variant: 'danger',
  })
  if (!ok) return
  try {
    await leadReportsApi.removeCost(c.id)
    toast.success(t('leads.report.cost.deleted'))
    emit('changed')
    await loadList()
  } catch (e) {
    toast.error(detailedErrorMessage(e, t))
  }
}
</script>

<template>
  <BaseModal
    :open="open"
    :title="t('leads.report.cost.title')"
    :description="t('leads.report.cost.hint')"
    size="lg"
    @close="emit('close')"
  >
    <form id="cost-form" class="space-y-3" novalidate @submit.prevent="save">
      <div class="grid gap-3 sm:grid-cols-2">
        <BaseSelect
          v-model="source"
          :label="t('leads.report.cost.source')"
          :options="sourceOptions"
        />
        <BaseInput
          v-model="period"
          type="month"
          :label="t('leads.report.cost.period')"
          required
          :error="submitted && !periodValid ? t('leads.report.cost.errPeriod') : undefined"
          data-testid="cost-period"
        />
      </div>
      <MoneyInput
        v-model="amount"
        :label="t('leads.report.cost.amount')"
        :max="MAX_COST"
        :suffix="t('leads.report.cost.unit')"
        :error="submitted ? amountError : undefined"
        data-testid="cost-amount"
      />
      <BaseInput
        v-model="note"
        :label="t('leads.report.cost.note')"
        maxlength="200"
        data-testid="cost-note"
      />
    </form>

    <h3 class="mb-2 mt-5 text-sm font-semibold text-fg">{{ t('leads.report.cost.listTitle') }}</h3>
    <p v-if="loading" class="text-[13px] text-fg-muted">{{ t('common.loading') }}</p>
    <p v-else-if="listError" class="text-[13px] text-danger" role="alert">{{ listError }}</p>
    <p v-else-if="items.length === 0" class="text-[13px] text-fg-muted" data-testid="cost-empty">
      {{ t('leads.report.cost.empty') }}
    </p>
    <ul
      v-else
      class="divide-y divide-border rounded-lg border border-border"
      data-testid="cost-list"
    >
      <li
        v-for="c in items"
        :key="c.id"
        class="flex items-center gap-2 px-3 py-2 text-sm"
        data-testid="cost-item"
      >
        <button
          type="button"
          class="min-w-0 flex-1 rounded text-left hover:text-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
          :aria-label="
            t('leads.report.cost.editAria', {
              source: t(`leads.sources.${c.source}`),
              period: c.period,
            })
          "
          @click="edit(c)"
        >
          <span class="font-medium text-fg">{{ t(`leads.sources.${c.source}`) }}</span>
          <span class="text-fg-muted"> · {{ c.period }}</span>
          <span v-if="c.note" class="block truncate text-[13px] text-fg-muted">{{ c.note }}</span>
        </button>
        <span class="whitespace-nowrap tabular-nums text-fg">{{ formatSom(c.amount) }}</span>
        <button
          type="button"
          class="rounded p-1.5 text-fg-muted hover:bg-surface-muted hover:text-danger focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
          :aria-label="
            t('leads.report.cost.deleteAria', {
              source: t(`leads.sources.${c.source}`),
              period: c.period,
            })
          "
          data-testid="cost-delete"
          @click="remove(c)"
        >
          <Trash2 class="h-4 w-4" aria-hidden="true" />
        </button>
      </li>
    </ul>

    <template #footer>
      <BaseButton variant="secondary" :disabled="saving" @click="emit('close')">
        {{ t('common.close') }}
      </BaseButton>
      <BaseButton type="submit" form="cost-form" :loading="saving" data-testid="cost-save">
        {{ t('common.save') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
