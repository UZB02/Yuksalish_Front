<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { AlertTriangle, CheckCircle2, ChevronDown } from 'lucide-vue-next'
import { isApiError } from '@/api/errors'
import {
  financeApi,
  type BulkCreatePreview,
  type BulkCreateResult,
  type BulkSkipReason,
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
import { formatSom } from '@/utils/money'
import { todayTashkent } from '@/utils/scoring'

/**
 * Ommaviy yaratish ustasi (finance.manage), 3 qadam:
 *  1. Sinflar va tarif (faqat tarifga mos sinflar), boshlanish sanasi;
 *  2. Sinov hisobi (dry-run, hech narsa yozilmaydi): kimlar yaratiladi/o'tkaziladi, boshlanish oyi, catch-up;
 *  3. Tasdiq: "N ta shartnomani yaratish". Bitta idempotencyKey butun ustaga; kalit faqat yangi preview
 *     (previewHash o'zgarishi) yoki muvaffaqiyatdan keyin almashadi, tarmoq/5xx dan keyin qayta bosish SHU kalit bilan.
 * 409 (ro'yxat o'zgargan) — yangi preview avtomatik olinadi va 2-qadamga qaytariladi.
 */
const props = defineProps<{ open: boolean; years: SelectOption[]; defaultYearId: string }>()
const emit = defineEmits<{ close: []; done: [result: BulkCreateResult] }>()

const { t } = useI18n()
const access = useFinanceAccess()

const step = ref<1 | 2 | 3>(1)
const yearId = ref('')
const plans = ref<FeePlan[]>([])
const planId = ref('')
const classes = ref<FinanceClass[]>([])
const selected = ref<string[]>([])
const startDate = ref('')
const loadingLookups = ref(false)
const lookupError = ref('')
const previewing = ref(false)
const preview = ref<BulkCreatePreview | null>(null)
const submitting = ref(false)
const serverError = ref('')
const notice = ref('')
const result = ref<BulkCreateResult | null>(null)
let seq = 0
let lookupSeq = 0

const { key, rotate } = useIdempotencyKey(() => preview.value?.previewHash ?? '')

const monthStart = () => `${todayTashkent().slice(0, 7)}-01`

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
    step.value = 1
    preview.value = null
    result.value = null
    serverError.value = ''
    notice.value = ''
    submitting.value = false
    previewing.value = false
    startDate.value = monthStart()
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
  { value: '', label: t('finance.bulkCreate.planPlaceholder') },
  ...plans.value.map((p) => ({
    value: p.id,
    label: `${p.name} · ${formatSom(p.monthlyAmount)} ${t('finance.money.unit')}`,
  })),
])

/** Faqat tarifga mos sinflar. Tarifda sinf ham, daraja ham yo'q bo'lsa — hammasi. */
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
const allSelected = computed(
  () => eligibleClasses.value.length > 0 && selected.value.length === eligibleClasses.value.length,
)
function toggleAll(v: boolean) {
  selected.value = v ? eligibleClasses.value.map((c) => c.id) : []
}
function toggleClass(id: string, v: boolean) {
  selected.value = v ? [...selected.value, id] : selected.value.filter((x) => x !== id)
}

const dateOk = computed(() => /^\d{4}-\d{2}-\d{2}$/.test(startDate.value))
const pastStart = computed(
  () => dateOk.value && startDate.value.slice(0, 7) < todayTashkent().slice(0, 7),
)
const step1Valid = computed(
  () => !!yearId.value && !!planId.value && selected.value.length > 0 && dateOk.value,
)

/** Parametr o'zgarsa preview eskiradi: qayta olish majburiy */
watch([yearId, planId, selected, startDate], () => {
  if (result.value) return
  seq++
  preview.value = null
  previewing.value = false
  notice.value = ''
  serverError.value = ''
  if (step.value !== 1) step.value = 1
})

function input() {
  return {
    academicYearId: yearId.value,
    feePlanId: planId.value,
    classIds: [...selected.value],
    startDate: startDate.value,
  }
}

async function loadPreview(): Promise<boolean> {
  const my = ++seq
  previewing.value = true
  serverError.value = ''
  try {
    const p = await financeApi.bulkContractsPreview(input())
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
  if (!step1Valid.value || previewing.value) return
  notice.value = ''
  if (await loadPreview()) step.value = 2
}

const toCreateCount = computed(() => preview.value?.counts.toCreate ?? 0)
const canConfirm = computed(
  () =>
    !!preview.value &&
    toCreateCount.value > 0 &&
    !submitting.value &&
    !previewing.value &&
    !result.value,
)

async function onConfirm() {
  const p = preview.value
  if (!canConfirm.value || !p) return
  submitting.value = true
  serverError.value = ''
  notice.value = ''
  try {
    const res = await financeApi.bulkContractsConfirm({
      ...input(),
      previewHash: p.previewHash,
      idempotencyKey: key.value,
    })
    rotate()
    result.value = res
    emit('done', res)
  } catch (e) {
    if (isApiError(e) && e.status === 409) {
      // Ma'lumot o'zgargan: eski hash bilan tasdiqlanmaydi; yangi preview va yangi kalit
      rotate()
      submitting.value = false
      const ok = await loadPreview()
      step.value = 2
      if (ok) notice.value = t('finance.bulkCreate.changed')
      else serverError.value = serverError.value || financeErrorMessage(e, t)
      return
    }
    // Kalit o'zgarmaydi: tarmoq/5xx dan keyin qayta bosish shu kalit bilan (ikki marta yozilmaydi)
    serverError.value = financeErrorMessage(e, t)
  } finally {
    submitting.value = false
  }
}

function next() {
  if (step.value === 1) void runPreview()
  else if (step.value === 2 && toCreateCount.value > 0) step.value = 3
  else if (step.value === 3) void onConfirm()
}
function back() {
  if (submitting.value) return
  if (step.value > 1) step.value = (step.value - 1) as 1 | 2
}

const REASONS: BulkSkipReason[] = ['active', 'draft', 'overlap']
const skippedBy = computed(() =>
  REASONS.map((r) => ({
    reason: r,
    rows: (preview.value?.skipped ?? []).filter((s) => s.reason === r),
  })).filter((g) => g.rows.length > 0),
)
const noPayer = computed(() => (preview.value?.toCreate ?? []).filter((r) => !r.payer).length)
const classNames = computed(() =>
  eligibleClasses.value
    .filter((c) => selected.value.includes(c.id))
    .map((c) => c.name)
    .join(', '),
)
const firstMonthNote = computed(() => {
  const f = preview.value?.firstMonthFactor
  if (!f) return ''
  if (!f.billable) return t('finance.bulkCreate.firstNotBillable')
  return f.note ?? t('finance.bulkCreate.firstFull')
})
const stepKeys = ['step1', 'step2', 'step3'] as const
const confirmText = computed(() => t('finance.bulkCreate.confirm', { n: toCreateCount.value }))
const showApproveWarn = computed(() => (preview.value?.requiresApprove ?? pastStart.value) === true)
</script>

<template>
  <BaseModal
    :open="open"
    :title="t('finance.bulkCreate.title')"
    :description="t('finance.bulkCreate.note')"
    size="lg"
    persistent
    @close="emit('close')"
  >
    <ol
      v-if="!result"
      class="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm"
      :aria-label="t('finance.bulkCreate.steps')"
      data-testid="bulk-steps"
    >
      <li
        v-for="(k, i) in stepKeys"
        :key="k"
        class="flex items-center gap-2"
        :aria-current="step === i + 1 ? 'step' : undefined"
      >
        <span
          class="flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold"
          :class="
            step === i + 1
              ? 'bg-primary-600 text-white'
              : step > i + 1
                ? 'bg-success-soft text-success'
                : 'bg-surface-muted text-fg-muted'
          "
        >
          {{ i + 1 }}
        </span>
        <span :class="step === i + 1 ? 'font-medium text-fg' : 'text-fg-muted'">
          {{ t(`finance.bulkCreate.${k}`) }}
        </span>
      </li>
    </ol>

    <!-- NATIJA -->
    <div v-if="result" class="space-y-3" data-testid="bulk-result">
      <div class="flex items-start gap-3 rounded-lg border border-success/40 bg-success-soft p-3">
        <CheckCircle2 class="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden="true" />
        <div class="text-sm text-fg">
          <p class="font-semibold" data-testid="bulk-result-count">
            {{ t('finance.bulkCreate.resultCreated', { n: result.result.counts.created }) }}
          </p>
          <p class="mt-1" data-testid="bulk-result-range">
            {{
              t('finance.bulkCreate.resultRange', {
                first: result.result.numbers.first,
                last: result.result.numbers.last,
              })
            }}
          </p>
          <p class="mt-1 text-fg-muted">
            {{
              t('finance.bulkCreate.resultCharged', {
                contracts: result.result.charged.contracts,
                months: result.result.charged.months,
              })
            }}
          </p>
        </div>
      </div>
      <div
        v-if="result.result.chargeErrors.length > 0"
        class="rounded-lg border border-warning/40 bg-warning-soft p-3 text-sm text-fg"
        role="alert"
        data-testid="bulk-charge-errors"
      >
        <p class="flex items-center gap-2 font-medium">
          <AlertTriangle class="h-4 w-4 shrink-0" aria-hidden="true" />
          {{ t('finance.bulkCreate.chargeErrors', { n: result.result.chargeErrors.length }) }}
        </p>
        <p class="mt-1 text-fg-muted">{{ t('finance.bulkCreate.chargeErrorsHint') }}</p>
      </div>
    </div>

    <!-- 1-QADAM -->
    <div v-else-if="step === 1" class="space-y-4" data-testid="bulk-step1">
      <BaseSelect
        v-model="yearId"
        :label="t('finance.plans.year')"
        :options="years"
        :disabled="previewing"
        data-testid="bulk-year"
      />
      <BaseSelect
        v-model="planId"
        :label="t('finance.contracts.plan')"
        :options="planOptions"
        :disabled="previewing || loadingLookups"
        data-testid="bulk-plan"
      />
      <p v-if="!loadingLookups && !lookupError && plans.length === 0" class="text-sm text-fg-muted">
        {{ t('finance.bulkCreate.noPlans') }}
      </p>
      <p v-if="lookupError" class="rounded-lg bg-danger-soft p-3 text-sm text-danger" role="alert">
        {{ lookupError }}
      </p>

      <fieldset v-if="plan" class="min-w-0">
        <legend class="mb-1.5 text-sm font-medium text-fg">
          {{ t('finance.bulkCreate.classes') }}
        </legend>
        <p v-if="eligibleClasses.length === 0" class="text-sm text-fg-muted">
          {{ t('finance.bulkCreate.noClasses') }}
        </p>
        <template v-else>
          <BaseCheckbox
            :model-value="allSelected"
            :label="t('finance.bulkCreate.allClasses')"
            class="mb-2"
            data-testid="bulk-all-classes"
            @update:model-value="toggleAll"
          />
          <div
            class="grid max-h-52 gap-x-4 gap-y-2 overflow-auto rounded-lg border border-border p-3 sm:grid-cols-3"
            data-testid="bulk-classes"
          >
            <BaseCheckbox
              v-for="c in eligibleClasses"
              :key="c.id"
              :model-value="selected.includes(c.id)"
              :label="c.name"
              data-testid="bulk-class"
              @update:model-value="(v: boolean) => toggleClass(c.id, v)"
            />
          </div>
        </template>
      </fieldset>

      <BaseInput
        v-model="startDate"
        type="date"
        :label="t('finance.contracts.startDate')"
        :hint="t('finance.bulkCreate.startHint')"
        required
        :disabled="previewing"
        data-testid="bulk-start"
      />
      <p
        v-if="pastStart"
        class="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning-soft p-3 text-sm text-fg"
        role="status"
        data-testid="bulk-past-warn"
      >
        <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        {{ t('finance.bulkCreate.pastWarn') }}
      </p>
    </div>

    <!-- 2-QADAM -->
    <div v-else-if="step === 2 && preview" class="space-y-3" data-testid="bulk-step2">
      <p
        v-if="notice"
        class="rounded-lg border border-warning/40 bg-warning-soft p-3 text-sm text-fg"
        role="status"
        data-testid="bulk-notice"
      >
        {{ notice }}
      </p>
      <div class="flex flex-wrap items-center gap-2">
        <BaseBadge tone="info" data-testid="bulk-dry-badge">
          {{ t('finance.bulkCreate.nothingWritten') }}
        </BaseBadge>
        <BaseBadge v-if="preview.requiresApprove" tone="warning" data-testid="bulk-approve-badge">
          {{ t('finance.bulkCreate.needsApprove') }}
        </BaseBadge>
      </div>
      <dl
        class="divide-y divide-border rounded-lg border border-border text-sm"
        data-testid="bulk-summary"
      >
        <div class="grid grid-cols-[9rem_1fr] gap-3 px-3 py-2 sm:grid-cols-[12rem_1fr]">
          <dt class="text-fg-muted">{{ t('finance.bulkCreate.sumClasses') }}</dt>
          <dd class="text-fg">{{ classNames }}</dd>
        </div>
        <div class="grid grid-cols-[9rem_1fr] gap-3 px-3 py-2 sm:grid-cols-[12rem_1fr]">
          <dt class="text-fg-muted">{{ t('finance.contracts.plan') }}</dt>
          <dd class="text-fg">
            {{ preview.plan.name }} ·
            <span class="tabular-nums">{{ formatSom(preview.plan.monthlyAmount) }}</span>
            {{ t('finance.money.unit') }}
          </dd>
        </div>
        <div class="grid grid-cols-[9rem_1fr] gap-3 px-3 py-2 sm:grid-cols-[12rem_1fr]">
          <dt class="text-fg-muted">{{ t('finance.bulkCreate.sumStudents') }}</dt>
          <dd class="tabular-nums text-fg" data-testid="bulk-students">
            {{ preview.counts.students }}
          </dd>
        </div>
        <div class="grid grid-cols-[9rem_1fr] gap-3 px-3 py-2 sm:grid-cols-[12rem_1fr]">
          <dt class="text-fg-muted">{{ t('finance.bulkCreate.sumSkipped') }}</dt>
          <dd class="text-fg" data-testid="bulk-skipped">
            <span class="tabular-nums">{{ preview.counts.skipped }}</span>
            <div v-for="g in skippedBy" :key="g.reason" class="mt-1">
              <details>
                <summary
                  class="flex cursor-pointer list-none items-center gap-1 text-fg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
                  data-testid="bulk-skip-group"
                >
                  <ChevronDown class="h-3.5 w-3.5" aria-hidden="true" />
                  {{ t(`finance.bulkCreate.skip.${g.reason}`) }}: {{ g.rows.length }}
                </summary>
                <ul class="mt-1 max-h-40 overflow-auto pl-5 text-xs text-fg-muted">
                  <li v-for="r in g.rows" :key="r.studentId">
                    {{ r.fullName }} · {{ r.className }}
                  </li>
                </ul>
              </details>
            </div>
          </dd>
        </div>
        <div class="grid grid-cols-[9rem_1fr] gap-3 px-3 py-2 sm:grid-cols-[12rem_1fr]">
          <dt class="font-medium text-fg">{{ t('finance.bulkCreate.sumToCreate') }}</dt>
          <dd class="font-semibold tabular-nums text-fg" data-testid="bulk-to-create">
            {{ preview.counts.toCreate }}
          </dd>
        </div>
        <div class="grid grid-cols-[9rem_1fr] gap-3 px-3 py-2 sm:grid-cols-[12rem_1fr]">
          <dt class="text-fg-muted">{{ t('finance.bulkCreate.sumStartPeriod') }}</dt>
          <dd class="text-fg">
            <span class="tabular-nums" data-testid="bulk-start-period">
              {{ preview.startPeriod }}
            </span>
            <span class="block text-xs text-fg-muted" data-testid="bulk-first-note">
              {{ firstMonthNote }}
            </span>
          </dd>
        </div>
        <div class="grid grid-cols-[9rem_1fr] gap-3 px-3 py-2 sm:grid-cols-[12rem_1fr]">
          <dt class="text-fg-muted">{{ t('finance.bulkCreate.sumPast') }}</dt>
          <dd class="text-fg" data-testid="bulk-catchup">
            {{ t('finance.bulkCreate.pastMonths', { n: preview.pastMonths }) }}
            <span v-if="preview.pastMonths > 0">
              · {{ t('finance.bulkCreate.catchUp') }}
              <span class="tabular-nums">{{ formatSom(preview.catchUpTotal) }}</span>
              {{ t('finance.money.unit') }}
            </span>
          </dd>
        </div>
        <div class="grid grid-cols-[9rem_1fr] gap-3 px-3 py-2 sm:grid-cols-[12rem_1fr]">
          <dt class="text-fg-muted">{{ t('finance.bulkCreate.sumCurrent') }}</dt>
          <dd class="text-fg">
            <span class="tabular-nums">{{ formatSom(preview.currentMonthTotal) }}</span>
            {{ t('finance.money.unit') }}
          </dd>
        </div>
        <div class="grid grid-cols-[9rem_1fr] gap-3 px-3 py-2 sm:grid-cols-[12rem_1fr]">
          <dt class="text-fg-muted">{{ t('finance.bulkCreate.sumNoPayer') }}</dt>
          <dd class="tabular-nums text-fg" data-testid="bulk-no-payer">{{ noPayer }}</dd>
        </div>
      </dl>
      <p
        v-if="preview.counts.toCreate === 0"
        class="rounded-lg bg-surface-muted p-3 text-sm text-fg-muted"
        data-testid="bulk-none"
      >
        {{ t('finance.bulkCreate.nothingToCreate') }}
      </p>
    </div>

    <!-- 3-QADAM -->
    <div v-else-if="step === 3 && preview" class="space-y-3" data-testid="bulk-step3">
      <p
        v-if="notice"
        class="rounded-lg border border-warning/40 bg-warning-soft p-3 text-sm text-fg"
        role="status"
        data-testid="bulk-notice"
      >
        {{ notice }}
      </p>
      <div class="rounded-lg border border-border bg-surface-muted/60 p-3 text-sm text-fg">
        <p class="font-semibold">
          {{ t('finance.bulkCreate.confirmLead', { n: preview.counts.toCreate }) }}
        </p>
        <p class="mt-1 text-fg-muted">
          {{
            t('finance.bulkCreate.confirmDetail', {
              plan: preview.plan.name,
              amount: formatSom(preview.plan.monthlyAmount),
              period: preview.startPeriod,
            })
          }}
        </p>
        <p v-if="preview.pastMonths > 0" class="mt-1 text-fg-muted">
          {{
            t('finance.bulkCreate.confirmCatchUp', {
              months: preview.pastMonths,
              total: formatSom(preview.catchUpTotal),
            })
          }}
        </p>
      </div>
      <p
        v-if="showApproveWarn && !access.canApprove.value"
        class="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning-soft p-3 text-sm text-fg"
        role="status"
        data-testid="bulk-approve-missing"
      >
        <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        {{ t('finance.bulkCreate.approveMissing') }}
      </p>
    </div>

    <p
      v-if="serverError"
      class="mt-3 whitespace-pre-line rounded-lg bg-danger-soft p-3 text-sm text-danger"
      role="alert"
      data-testid="bulk-error"
    >
      {{ serverError }}
    </p>

    <template #footer>
      <template v-if="result">
        <BaseButton data-testid="bulk-close" @click="emit('close')">
          {{ t('common.close') }}
        </BaseButton>
      </template>
      <template v-else>
        <BaseButton
          variant="secondary"
          :disabled="submitting || previewing"
          data-testid="bulk-cancel"
          @click="step === 1 ? emit('close') : back()"
        >
          {{ step === 1 ? t('common.cancel') : t('finance.bulkCreate.back') }}
        </BaseButton>
        <BaseButton
          v-if="step === 1"
          :loading="previewing"
          :disabled="!step1Valid || previewing"
          data-testid="bulk-preview"
          @click="next"
        >
          {{ t('finance.bulkCreate.runPreview') }}
        </BaseButton>
        <BaseButton
          v-else-if="step === 2"
          :disabled="toCreateCount === 0 || previewing"
          data-testid="bulk-next"
          @click="next"
        >
          {{ t('finance.bulkCreate.next') }}
        </BaseButton>
        <BaseButton
          v-else
          :loading="submitting"
          :disabled="!canConfirm"
          data-testid="bulk-confirm"
          @click="next"
        >
          {{ confirmText }}
        </BaseButton>
      </template>
    </template>
  </BaseModal>
</template>
