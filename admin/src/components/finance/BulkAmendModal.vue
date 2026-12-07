<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { AlertTriangle, CheckCircle2, ChevronDown, Lock } from 'lucide-vue-next'
import { isApiError } from '@/api/errors'
import {
  financeApi,
  type BulkAmendInput,
  type BulkAmendPreview,
  type BulkAmendResult,
  type FeePlan,
  type FinanceClass,
} from '@/api/finance.api'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseCheckbox from '@/components/ui/BaseCheckbox.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseSelect, { type SelectOption } from '@/components/ui/BaseSelect.vue'
import { useFinanceAccess } from '@/composables/useFinanceAccess'
import { useIdempotencyKey } from '@/composables/useIdempotencyKey'
import { financeErrorMessage } from '@/utils/financeErrors'
import { formatSignedSom, formatSom, validateSom } from '@/utils/money'
import { todayTashkent } from '@/utils/scoring'
import MoneyInput from './MoneyInput.vue'

/**
 * Summani ommaviy yangilash (finance.manage): tarif bo'yicha barcha shartnomalarga bitta kelishuv.
 * Oqim: forma -> sinov hisobi (hech narsa yozilmaydi) -> tasdiq. Qoidalar:
 *  - parametr o'zgarsa preview eskiradi (formaga qaytib qayta olish majburiy);
 *  - o'tgan oyga ta'sir qilsa finance.approve, jami Σ|farq| chegaradan katta bo'lsa FAQAT superadmin
 *    (boshqalarda tugma o'chiq + sabab; server baribir tekshiradi);
 *  - bitta idempotencyKey: yangi preview (previewHash) yoki muvaffaqiyatdan keyin almashadi, tarmoq/5xx
 *    dan keyin qayta bosish SHU kalit bilan; 409 -> yangi preview avtomatik.
 */
const props = defineProps<{ open: boolean; years: SelectOption[]; defaultYearId: string }>()
const emit = defineEmits<{ close: []; done: [result: BulkAmendResult] }>()

const { t } = useI18n()
const access = useFinanceAccess()
const reasonId = useId()

const stage = ref<'form' | 'preview'>('form')
const yearId = ref('')
const plans = ref<FeePlan[]>([])
const planId = ref('')
const classes = ref<FinanceClass[]>([])
const selected = ref<string[]>([])
const from = ref('')
const amount = ref<number | null>(null)
const reason = ref('')
const includeCustom = ref(false)
const updatePlan = ref(true)
const loadingLookups = ref(false)
const lookupError = ref('')
const previewing = ref(false)
const preview = ref<BulkAmendPreview | null>(null)
const submitting = ref(false)
const serverError = ref('')
const notice = ref('')
const result = ref<BulkAmendResult | null>(null)
let seq = 0
let lookupSeq = 0

const { key, rotate } = useIdempotencyKey(() => preview.value?.previewHash ?? '')

async function loadLookups() {
  const my = ++lookupSeq
  plans.value = []
  classes.value = []
  planId.value = ''
  selected.value = []
  lookupError.value = ''
  if (!yearId.value) return
  loadingLookups.value = true
  try {
    // Biri yiqilsa ikkinchisi baribir ko'rinadi
    const [p, c] = await Promise.allSettled([
      financeApi.feePlans({ academicYearId: yearId.value, isActive: true }),
      financeApi.classes(yearId.value),
    ])
    if (my !== lookupSeq) return
    if (p.status === 'fulfilled') plans.value = p.value.items
    if (c.status === 'fulfilled') classes.value = c.value
    const failed = p.status === 'rejected' ? p.reason : c.status === 'rejected' ? c.reason : null
    if (failed) lookupError.value = financeErrorMessage(failed, t)
  } finally {
    if (my === lookupSeq) loadingLookups.value = false
  }
}
watch(yearId, () => void loadLookups())

watch(
  () => props.open,
  (o) => {
    if (!o) {
      seq++
      lookupSeq++
      return
    }
    stage.value = 'form'
    preview.value = null
    result.value = null
    from.value = todayTashkent().slice(0, 7)
    amount.value = null
    reason.value = ''
    includeCustom.value = false
    updatePlan.value = true
    serverError.value = ''
    notice.value = ''
    submitting.value = false
    previewing.value = false
    rotate()
    if (yearId.value === props.defaultYearId) void loadLookups()
    else yearId.value = props.defaultYearId
  },
  { immediate: true },
)
onBeforeUnmount(() => {
  seq++
  lookupSeq++
})

const plan = computed(() => plans.value.find((p) => p.id === planId.value) ?? null)
const planOptions = computed<SelectOption[]>(() => [
  { value: '', label: t('finance.bulkAmend.planPlaceholder') },
  ...plans.value.map((p) => ({
    value: p.id,
    label: `${p.name} · ${formatSom(p.monthlyAmount)} ${t('finance.money.unit')}`,
  })),
])
const eligibleClasses = computed(() => {
  const p = plan.value
  if (!p) return []
  const byId = p.classIds?.length ? new Set(p.classIds) : null
  const byGrade = p.gradeLevels?.length ? new Set(p.gradeLevels) : null
  return classes.value.filter((c) => {
    if (!byId && !byGrade) return true
    return !!(byId?.has(c.id) || byGrade?.has(c.grade))
  })
})
watch(planId, () => {
  const ok = new Set(eligibleClasses.value.map((c) => c.id))
  selected.value = selected.value.filter((id) => ok.has(id))
})
function toggleClass(id: string, v: boolean) {
  selected.value = v ? [...selected.value, id] : selected.value.filter((x) => x !== id)
}

const trimmed = computed(() => reason.value.trim())
const reasonOk = computed(() => trimmed.value.length >= 3 && trimmed.value.length <= 300)
const fromOk = computed(() => /^\d{4}-(0[1-9]|1[0-2])$/.test(from.value))
const formValid = computed(
  () =>
    !!planId.value &&
    fromOk.value &&
    reasonOk.value &&
    amount.value !== null &&
    validateSom(amount.value) === null,
)

/** Har qanday parametr o'zgarsa preview eskiradi */
watch([yearId, planId, selected, from, amount, reason, includeCustom, updatePlan], () => {
  if (result.value) return
  seq++
  preview.value = null
  previewing.value = false
  notice.value = ''
  serverError.value = ''
  stage.value = 'form'
})

function input(): BulkAmendInput {
  return {
    feePlanId: planId.value,
    effectiveFrom: from.value,
    monthlyAmount: amount.value ?? 0,
    reason: trimmed.value,
    ...(selected.value.length > 0 ? { classIds: [...selected.value] } : {}),
    includeCustom: includeCustom.value,
    updatePlan: updatePlan.value,
  }
}

async function loadPreview(): Promise<boolean> {
  const my = ++seq
  previewing.value = true
  serverError.value = ''
  try {
    const p = await financeApi.bulkAmendPreview(input())
    if (my !== seq) return false
    preview.value = p
    return true
  } catch (e) {
    if (my !== seq) return false
    preview.value = null
    serverError.value = financeErrorMessage(e, t)
    return false
  } finally {
    if (my === seq) previewing.value = false
  }
}

async function runPreview() {
  if (!formValid.value || previewing.value) return
  notice.value = ''
  if (await loadPreview()) stage.value = 'preview'
}

const targets = computed(() => preview.value?.targets ?? [])
const superLocked = computed(
  () => !!preview.value?.requiresSuperadmin && !access.isSuperadmin.value,
)
const approveLocked = computed(() => !!preview.value?.requiresApprove && !access.canApprove.value)
const canConfirm = computed(
  () =>
    !!preview.value &&
    targets.value.length > 0 &&
    !superLocked.value &&
    !approveLocked.value &&
    !submitting.value &&
    !previewing.value &&
    !result.value,
)
const lockReason = computed(() => {
  const p = preview.value
  if (!p) return ''
  if (superLocked.value)
    return t('finance.bulkAmend.superOnly', {
      abs: formatSom(p.recalc.absTotal),
      threshold: formatSom(p.threshold),
    })
  if (approveLocked.value) return t('finance.bulkAmend.approveMissing')
  return ''
})

async function onConfirm() {
  const p = preview.value
  if (!canConfirm.value || !p) return
  submitting.value = true
  serverError.value = ''
  notice.value = ''
  try {
    const res = await financeApi.bulkAmendConfirm({
      ...input(),
      previewHash: p.previewHash,
      idempotencyKey: key.value,
    })
    rotate()
    result.value = res
    emit('done', res)
  } catch (e) {
    if (isApiError(e) && e.status === 409) {
      rotate()
      submitting.value = false
      const ok = await loadPreview()
      stage.value = 'preview'
      if (ok) notice.value = t('finance.bulkAmend.changed')
      else serverError.value = serverError.value || financeErrorMessage(e, t)
      return
    }
    // Kalit o'zgarmaydi: tarmoq/5xx dan keyin qayta bosish shu kalit bilan
    serverError.value = financeErrorMessage(e, t)
  } finally {
    submitting.value = false
  }
}

const sameRows = computed(() => (preview.value?.skipped ?? []).filter((s) => s.reason === 'same'))
const customRows = computed(() =>
  (preview.value?.skipped ?? []).filter((s) => s.reason === 'custom'),
)
const tone = (n: number) => (n < 0 ? 'text-danger' : n > 0 ? 'text-success' : 'text-fg')
const confirmText = computed(() =>
  t('finance.bulkAmend.confirm', { n: preview.value?.targets.length ?? 0 }),
)
</script>

<template>
  <BaseModal
    :open="open"
    :title="t('finance.bulkAmend.title')"
    :description="t('finance.bulkAmend.note')"
    size="xl"
    persistent
    @close="emit('close')"
  >
    <!-- NATIJA -->
    <div v-if="result" class="space-y-3" data-testid="bamend-result">
      <div class="flex items-start gap-3 rounded-lg border border-success/40 bg-success-soft p-3">
        <CheckCircle2 class="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden="true" />
        <div class="text-sm text-fg">
          <p class="font-semibold" data-testid="bamend-result-count">
            {{ t('finance.bulkAmend.resultDone', { n: result.result.counts.amendments }) }}
          </p>
          <p class="mt-1 text-fg-muted">
            {{
              t('finance.bulkAmend.resultAdjust', {
                n: result.result.counts.adjustments,
                total: formatSignedSom(result.result.recalc.total),
              })
            }}
          </p>
          <p v-if="result.result.planUpdated" class="mt-1 text-fg-muted">
            {{ t('finance.bulkAmend.resultPlan') }}
          </p>
        </div>
      </div>
    </div>

    <!-- FORMA -->
    <div v-else-if="stage === 'form'" class="space-y-4" data-testid="bamend-form">
      <div class="grid gap-3 sm:grid-cols-2">
        <BaseSelect
          v-model="yearId"
          :label="t('finance.plans.year')"
          :options="years"
          :disabled="previewing"
          data-testid="bamend-year"
        />
        <BaseSelect
          v-model="planId"
          :label="t('finance.contracts.plan')"
          :options="planOptions"
          :disabled="previewing || loadingLookups"
          data-testid="bamend-plan"
        />
      </div>
      <p v-if="!loadingLookups && !lookupError && plans.length === 0" class="text-sm text-fg-muted">
        {{ t('finance.bulkCreate.noPlans') }}
      </p>
      <p v-if="lookupError" class="rounded-lg bg-danger-soft p-3 text-sm text-danger" role="alert">
        {{ lookupError }}
      </p>
      <div class="grid gap-3 sm:grid-cols-2">
        <BaseInput
          v-model="from"
          type="month"
          :label="t('finance.amendment.from')"
          :hint="t('finance.amendment.fromHint')"
          required
          :disabled="previewing"
          data-testid="bamend-from"
        />
        <MoneyInput
          v-model="amount"
          :label="t('finance.amendment.newAmount')"
          :suffix="t('finance.money.unit')"
          :disabled="previewing"
        />
      </div>
      <div>
        <label :for="reasonId" class="mb-1.5 block text-sm font-medium text-fg">
          {{ t('finance.reverse.reason') }}
        </label>
        <textarea
          :id="reasonId"
          v-model="reason"
          rows="2"
          maxlength="300"
          class="w-full rounded-lg border border-border bg-surface p-3 text-sm text-fg outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/30"
          data-testid="bamend-reason"
        />
        <p v-if="reason !== '' && !reasonOk" class="mt-1 text-sm text-danger">
          {{ t('finance.reverse.reasonRule') }}
        </p>
      </div>

      <fieldset v-if="plan && eligibleClasses.length > 0" class="min-w-0">
        <legend class="mb-1.5 text-sm font-medium text-fg">
          {{ t('finance.bulkAmend.classes') }}
        </legend>
        <p class="mb-2 text-xs text-fg-muted">{{ t('finance.bulkAmend.classesHint') }}</p>
        <div
          class="grid max-h-40 gap-x-4 gap-y-2 overflow-auto rounded-lg border border-border p-3 sm:grid-cols-3"
          data-testid="bamend-classes"
        >
          <BaseCheckbox
            v-for="c in eligibleClasses"
            :key="c.id"
            :model-value="selected.includes(c.id)"
            :label="c.name"
            data-testid="bamend-class"
            @update:model-value="(v: boolean) => toggleClass(c.id, v)"
          />
        </div>
      </fieldset>

      <div class="space-y-2">
        <BaseCheckbox
          v-model="includeCustom"
          :label="t('finance.bulkAmend.includeCustom')"
          :description="t('finance.bulkAmend.includeCustomHint')"
          data-testid="bamend-custom"
        />
        <BaseCheckbox
          v-model="updatePlan"
          :label="t('finance.bulkAmend.updatePlan')"
          :description="t('finance.bulkAmend.updatePlanHint')"
          data-testid="bamend-update-plan"
        />
      </div>
    </div>

    <!-- SINOV HISOBI -->
    <div v-else-if="preview" class="space-y-3" data-testid="bamend-preview">
      <p
        v-if="notice"
        class="rounded-lg border border-warning/40 bg-warning-soft p-3 text-sm text-fg"
        role="status"
        data-testid="bamend-notice"
      >
        {{ notice }}
      </p>
      <div class="flex flex-wrap items-center gap-2">
        <BaseBadge tone="info">{{ t('finance.bulkCreate.nothingWritten') }}</BaseBadge>
        <BaseBadge v-if="preview.requiresApprove" tone="warning" data-testid="bamend-approve-badge">
          {{ t('finance.bulkAmend.needsApprove') }}
        </BaseBadge>
        <BaseBadge v-if="preview.requiresSuperadmin" tone="danger" data-testid="bamend-super-badge">
          {{ t('finance.bulkAmend.needsSuper') }}
        </BaseBadge>
      </div>

      <div class="grid gap-2 sm:grid-cols-3" data-testid="bamend-kpi">
        <div class="rounded-lg border border-border bg-surface-muted/60 p-3">
          <p class="text-xs text-fg-muted">{{ t('finance.bulkAmend.kpiTargets') }}</p>
          <p class="mt-1 text-lg font-semibold tabular-nums text-fg" data-testid="bamend-targets">
            {{ preview.counts.targets }}
          </p>
        </div>
        <div class="rounded-lg border border-border bg-surface-muted/60 p-3">
          <p class="text-xs text-fg-muted">{{ t('finance.bulkAmend.kpiSkipped') }}</p>
          <p class="mt-1 text-sm text-fg" data-testid="bamend-skipped">
            {{
              t('finance.bulkAmend.skippedSplit', {
                same: preview.counts.same,
                custom: preview.counts.custom,
                out: preview.counts.outOfTerm,
              })
            }}
          </p>
        </div>
        <div class="rounded-lg border border-border bg-surface-muted/60 p-3">
          <p class="text-xs text-fg-muted">{{ t('finance.bulkAmend.kpiYearly') }}</p>
          <p
            class="mt-1 text-lg font-semibold tabular-nums"
            :class="tone(preview.yearlyDelta)"
            data-testid="bamend-yearly"
          >
            {{ formatSignedSom(preview.yearlyDelta) }}
          </p>
        </div>
      </div>

      <div
        class="rounded-lg border border-border p-3 text-sm"
        :class="preview.recalc.months > 0 ? 'border-warning/40 bg-warning-soft' : ''"
        data-testid="bamend-recalc"
      >
        <p class="font-medium text-fg">{{ t('finance.bulkAmend.recalcTitle') }}</p>
        <p v-if="preview.recalc.months === 0" class="mt-1 text-fg-muted">
          {{ t('finance.bulkAmend.recalcNone') }}
        </p>
        <p v-else class="mt-1 text-fg">
          {{
            t('finance.bulkAmend.recalcText', {
              contracts: preview.recalc.contracts,
              months: preview.recalc.months,
            })
          }}
          <span class="font-semibold tabular-nums" :class="tone(preview.recalc.total)">
            {{ formatSignedSom(preview.recalc.total) }}
          </span>
          {{ t('finance.money.unit') }}
          <span class="text-xs text-fg-muted">
            ({{ t('finance.recalc.kpiAbs') }}: {{ formatSom(preview.recalc.absTotal) }} /
            {{ formatSom(preview.threshold) }})
          </span>
        </p>
      </div>

      <div
        v-if="lockReason"
        class="flex items-start gap-2 rounded-lg border border-dashed border-border bg-surface-muted p-3 text-sm text-fg"
        role="status"
        data-testid="bamend-locked"
      >
        <Lock class="mt-0.5 h-4 w-4 shrink-0 text-fg-muted" aria-hidden="true" />
        <p>{{ lockReason }}</p>
      </div>

      <p v-if="targets.length === 0" class="py-2 text-sm text-fg-muted" data-testid="bamend-none">
        {{ t('finance.bulkAmend.nothingToUpdate') }}
      </p>
      <div v-else class="max-h-72 overflow-auto rounded-lg border border-border">
        <table class="w-full min-w-[560px] text-sm" data-testid="bamend-table">
          <thead>
            <tr
              class="sticky top-0 border-b border-border bg-surface-muted text-left text-xs text-fg-muted"
            >
              <th scope="col" class="px-3 py-2 font-medium">
                {{ t('finance.contracts.colNumber') }}
              </th>
              <th scope="col" class="px-3 py-2 font-medium">
                {{ t('finance.contracts.colStudent') }}
              </th>
              <th scope="col" class="px-3 py-2 font-medium">{{ t('finance.contracts.class') }}</th>
              <th scope="col" class="px-3 py-2 text-right font-medium">
                {{ t('finance.bulkAmend.colAmount') }}
              </th>
              <th scope="col" class="px-3 py-2 text-right font-medium">
                {{ t('finance.bulkAmend.colRecalc') }}
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-border">
            <tr v-for="r in targets" :key="r.contractId" data-testid="bamend-row">
              <td class="whitespace-nowrap px-3 py-2 font-medium text-fg">
                {{ r.number }}
                <BaseBadge v-if="r.status === 'draft'" tone="neutral">
                  {{ t('finance.contractStatus.draft') }}
                </BaseBadge>
              </td>
              <td class="px-3 py-2 text-fg">{{ r.studentName }}</td>
              <td class="px-3 py-2 text-fg-muted">{{ r.className }}</td>
              <td class="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                <span class="text-fg-muted">{{ formatSom(r.currentAmount) }}</span>
                →
                <span class="font-medium text-fg">{{ formatSom(r.newAmount) }}</span>
                <span
                  v-if="r.effectiveFrom && r.effectiveFrom !== preview?.effectiveFrom"
                  class="block text-xs text-fg-muted"
                >
                  {{ t('finance.bulkAmend.fromStart', { period: r.effectiveFrom }) }}
                </span>
              </td>
              <td
                class="whitespace-nowrap px-3 py-2 text-right tabular-nums"
                :class="tone(r.recalcDelta)"
              >
                <template v-if="r.recalcMonths > 0">
                  {{ formatSignedSom(r.recalcDelta) }}
                  <span class="text-xs text-fg-muted">
                    · {{ t('finance.bulkAmend.monthsShort', { n: r.recalcMonths }) }}
                  </span>
                </template>
                <span v-else class="text-fg-muted">—</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <details v-if="sameRows.length > 0" data-testid="bamend-same">
        <summary
          class="flex cursor-pointer list-none items-center gap-1 text-sm text-fg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
        >
          <ChevronDown class="h-3.5 w-3.5" aria-hidden="true" />
          {{ t('finance.bulkAmend.skipSame', { n: sameRows.length }) }}
        </summary>
        <ul class="mt-1 max-h-32 overflow-auto pl-5 text-xs text-fg-muted">
          <li v-for="r in sameRows" :key="r.contractId">{{ r.studentName }} · {{ r.className }}</li>
        </ul>
      </details>
      <details v-if="customRows.length > 0" data-testid="bamend-custom-skipped">
        <summary
          class="flex cursor-pointer list-none items-center gap-1 text-sm text-fg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
        >
          <ChevronDown class="h-3.5 w-3.5" aria-hidden="true" />
          {{ t('finance.bulkAmend.skipCustom', { n: customRows.length }) }}
        </summary>
        <ul class="mt-1 max-h-32 overflow-auto pl-5 text-xs text-fg-muted">
          <li v-for="r in customRows" :key="r.contractId">
            {{ r.studentName }} · {{ r.className }}
          </li>
        </ul>
      </details>
      <p
        v-if="preview.counts.targets > 0 && !updatePlan"
        class="flex items-start gap-2 text-xs text-fg-muted"
      >
        <AlertTriangle class="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {{ t('finance.bulkAmend.planNotUpdated') }}
      </p>
    </div>

    <p
      v-if="serverError"
      class="mt-3 whitespace-pre-line rounded-lg bg-danger-soft p-3 text-sm text-danger"
      role="alert"
      data-testid="bamend-error"
    >
      {{ serverError }}
    </p>

    <template #footer>
      <template v-if="result">
        <BaseButton data-testid="bamend-close" @click="emit('close')">
          {{ t('common.close') }}
        </BaseButton>
      </template>
      <template v-else>
        <BaseButton
          variant="secondary"
          :disabled="submitting || previewing"
          data-testid="bamend-cancel"
          @click="stage === 'form' ? emit('close') : (stage = 'form')"
        >
          {{ stage === 'form' ? t('common.cancel') : t('finance.bulkCreate.back') }}
        </BaseButton>
        <BaseButton
          v-if="stage === 'form'"
          :loading="previewing"
          :disabled="!formValid || previewing"
          data-testid="bamend-preview-btn"
          @click="runPreview"
        >
          {{ t('finance.bulkCreate.runPreview') }}
        </BaseButton>
        <BaseButton
          v-else
          :loading="submitting"
          :disabled="!canConfirm"
          data-testid="bamend-confirm"
          @click="onConfirm"
        >
          {{ confirmText }}
        </BaseButton>
      </template>
    </template>
  </BaseModal>
</template>
