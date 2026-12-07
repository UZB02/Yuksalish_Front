<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Loader2, Search, X } from 'lucide-vue-next'
import {
  financeApi,
  type ContractCreateResult,
  type FeePlan,
  type FinanceStudentHit,
} from '@/api/finance.api'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseSelect, { type SelectOption } from '@/components/ui/BaseSelect.vue'
import { financeErrorMessage } from '@/utils/financeErrors'
import { validateSom } from '@/utils/money'
import { todayTashkent } from '@/utils/scoring'
import MoneyInput from './MoneyInput.vue'

/**
 * Yangi shartnoma (finance.manage): o'quvchi qidiruvi, o'quv yili, tarif (summa tarifdan avtomatik, lekin
 * o'zgartirsa bo'ladi), sanalar. Server qoralama (draft) yaratadi; o'tgan oydan boshlansa faollashtirish
 * finance.approve talab qiladi — bu server xabari bilan ko'rsatiladi.
 */
const props = defineProps<{ open: boolean; years: SelectOption[]; defaultYearId: string }>()
const emit = defineEmits<{ close: []; done: [contract: ContractCreateResult] }>()

const { t } = useI18n()
const searchId = useId()
const student = ref<FinanceStudentHit | null>(null)
const query = ref('')
const results = ref<FinanceStudentHit[]>([])
const searching = ref(false)
const searched = ref(false)
const searchError = ref('')
const yearId = ref('')
const plans = ref<FeePlan[]>([])
const planId = ref('')
const amount = ref<number | null>(null)
const startDate = ref('')
const endDate = ref('')
const submitting = ref(false)
const serverError = ref('')
let timer: ReturnType<typeof setTimeout> | null = null
let searchSeq = 0
let planSeq = 0

function runSearch(text: string) {
  if (timer) clearTimeout(timer)
  const q = text.trim()
  if (!q) {
    searchSeq++
    results.value = []
    searched.value = false
    searching.value = false
    return
  }
  timer = setTimeout(async () => {
    const my = ++searchSeq
    searching.value = true
    searchError.value = ''
    try {
      const list = await financeApi.search(q, 10)
      if (my !== searchSeq) return
      results.value = list
      searched.value = true
    } catch (e) {
      if (my !== searchSeq) return
      results.value = []
      searchError.value = financeErrorMessage(e, t)
    } finally {
      if (my === searchSeq) searching.value = false
    }
  }, 250)
}
watch(query, runSearch)
onBeforeUnmount(() => {
  if (timer) clearTimeout(timer)
  searchSeq++
  planSeq++
})

async function loadPlans() {
  const my = ++planSeq
  plans.value = []
  planId.value = ''
  if (!yearId.value) return
  try {
    const res = await financeApi.feePlans({ academicYearId: yearId.value, isActive: true })
    if (my === planSeq) plans.value = res.items
  } catch {
    // tarifsiz ham yaratish mumkin (summa qo'lda)
  }
}
watch(yearId, () => void loadPlans())

watch(
  () => props.open,
  (o) => {
    if (!o) return
    student.value = null
    query.value = ''
    results.value = []
    searched.value = false
    searchError.value = ''
    yearId.value = props.defaultYearId
    planId.value = ''
    amount.value = null
    startDate.value = todayTashkent()
    endDate.value = ''
    serverError.value = ''
    submitting.value = false
    void loadPlans()
  },
  { immediate: true },
)

const planOptions = computed<SelectOption[]>(() => [
  { value: '', label: t('finance.contracts.noPlan') },
  ...plans.value.map((p) => ({ value: p.id, label: p.name })),
])
function onPlan(id: string) {
  planId.value = id
  const p = plans.value.find((x) => x.id === id)
  if (p) amount.value = p.monthlyAmount
}

const datesOk = computed(
  () => !!startDate.value && (endDate.value === '' || endDate.value >= startDate.value),
)
const valid = computed(
  () =>
    !!student.value &&
    !!yearId.value &&
    datesOk.value &&
    amount.value !== null &&
    validateSom(amount.value) === null,
)

async function onSubmit() {
  if (!valid.value || submitting.value || !student.value || amount.value === null) return
  submitting.value = true
  serverError.value = ''
  try {
    const res = await financeApi.createContract({
      studentId: student.value.studentId,
      academicYearId: yearId.value,
      feePlanId: planId.value || null,
      monthlyAmount: amount.value,
      startDate: startDate.value,
      endDate: endDate.value || null,
    })
    emit('done', res)
    emit('close')
  } catch (e) {
    serverError.value = financeErrorMessage(e, t)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <BaseModal
    :open="open"
    :title="t('finance.contracts.createTitle')"
    :description="t('finance.contracts.createNote')"
    persistent
    @close="emit('close')"
  >
    <form class="space-y-4" @submit.prevent="onSubmit">
      <div
        v-if="student"
        class="flex items-center gap-3 rounded-lg border border-border bg-surface-muted p-3"
      >
        <div class="min-w-0 flex-1" data-testid="contract-student">
          <p class="truncate font-semibold text-fg">{{ student.fullName }}</p>
          <p class="text-sm text-fg-muted">{{ student.className }}</p>
        </div>
        <button
          type="button"
          class="rounded-lg p-2 text-fg-muted hover:bg-surface hover:text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
          :aria-label="t('finance.cash.changeStudent')"
          :disabled="submitting"
          @click="student = null"
        >
          <X class="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <div v-else>
        <label :for="searchId" class="mb-1.5 block text-sm font-medium text-fg">
          {{ t('finance.cash.searchLabel') }}
        </label>
        <div class="relative">
          <Search
            class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted"
            aria-hidden="true"
          />
          <input
            :id="searchId"
            v-model="query"
            type="text"
            autocomplete="off"
            :placeholder="t('finance.cash.searchPlaceholder')"
            class="h-10 w-full rounded-lg border border-border bg-surface pl-9 pr-9 text-sm text-fg outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/30"
            data-testid="contract-student-search"
          />
          <Loader2
            v-if="searching"
            class="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-fg-muted"
            aria-hidden="true"
          />
        </div>
        <ul
          v-if="searched || searchError"
          class="mt-2 max-h-56 divide-y divide-border overflow-auto rounded-lg border border-border bg-surface"
          data-testid="contract-student-results"
        >
          <li v-for="s in results" :key="s.studentId">
            <button
              type="button"
              class="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
              data-testid="contract-student-option"
              @click="student = s"
            >
              <span class="min-w-0 truncate">
                <span class="font-medium text-fg">{{ s.fullName }}</span>
                <span class="text-fg-muted"> · {{ s.className }}</span>
              </span>
              <BaseBadge v-if="s.activeContract" tone="warning">
                {{ t('finance.contracts.hasActive') }}
              </BaseBadge>
            </button>
          </li>
          <li
            v-if="searched && results.length === 0 && !searchError"
            class="px-3 py-3 text-sm text-fg-muted"
          >
            {{ t('finance.cash.noResults') }}
          </li>
          <li v-if="searchError" class="px-3 py-3 text-sm text-danger" role="alert">
            {{ searchError }}
          </li>
        </ul>
      </div>

      <BaseSelect
        v-model="yearId"
        :label="t('finance.plans.year')"
        :options="years"
        :disabled="submitting"
      />
      <BaseSelect
        :model-value="planId"
        :label="t('finance.contracts.plan')"
        :options="planOptions"
        :disabled="submitting"
        data-testid="contract-plan"
        @update:model-value="onPlan"
      />
      <MoneyInput
        v-model="amount"
        :label="t('finance.plans.monthly')"
        :suffix="t('finance.money.unit')"
        :disabled="submitting"
      />
      <div class="grid gap-3 sm:grid-cols-2">
        <BaseInput
          v-model="startDate"
          type="date"
          :label="t('finance.contracts.startDate')"
          required
          :disabled="submitting"
          data-testid="contract-start"
        />
        <BaseInput
          v-model="endDate"
          type="date"
          :label="t('finance.contracts.endDate')"
          :error="datesOk ? undefined : t('finance.contracts.datesRule')"
          :disabled="submitting"
          data-testid="contract-end"
        />
      </div>
      <p
        v-if="serverError"
        class="whitespace-pre-line rounded-lg bg-danger-soft p-3 text-sm text-danger"
        role="alert"
        data-testid="contract-error"
      >
        {{ serverError }}
      </p>
      <button type="submit" class="hidden" tabindex="-1" aria-hidden="true" />
    </form>
    <template #footer>
      <BaseButton variant="secondary" :disabled="submitting" @click="emit('close')">
        {{ t('common.cancel') }}
      </BaseButton>
      <BaseButton
        :loading="submitting"
        :disabled="!valid || submitting"
        data-testid="contract-submit"
        @click="onSubmit"
      >
        {{ t('finance.contracts.createSubmit') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
