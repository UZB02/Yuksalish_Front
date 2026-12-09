<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { AlertTriangle, ChevronRight, FileText, Pencil, Plus, RefreshCw } from 'lucide-vue-next'
import {
  financeApi,
  type ContractDetail,
  type FinanceDiscount,
  type StudentMonths,
} from '@/api/finance.api'
import AmendmentModal from '@/components/finance/AmendmentModal.vue'
import DiscountModal from '@/components/finance/DiscountModal.vue'
import DiscountsList from '@/components/finance/DiscountsList.vue'
import FinanceNotices from '@/components/finance/FinanceNotices.vue'
import PayerDocModal from '@/components/finance/PayerDocModal.vue'
import MonthsTable from '@/components/finance/MonthsTable.vue'
import RecalcModal from '@/components/finance/RecalcModal.vue'
import ReverseModal from '@/components/finance/ReverseModal.vue'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { useContractPdf } from '@/composables/useContractPdf'
import { useFinanceAccess } from '@/composables/useFinanceAccess'
import { useRecalcPrompt } from '@/composables/useRecalcPrompt'
import { useToast } from '@/composables/useToast'
import { useFinanceSettingsStore } from '@/stores/financeSettings'
import { statusTone } from '@/utils/contractStatus'
import { financeErrorMessage } from '@/utils/financeErrors'
import { formatDate } from '@/utils/format'
import { formatSom } from '@/utils/money'
import { todayTashkent } from '@/utils/scoring'

const { t } = useI18n()
const route = useRoute()
const toast = useToast()
const access = useFinanceAccess()
const financeSettings = useFinanceSettingsStore()
const pdf = useContractPdf()

const id = computed(() => String(route.params.id))
const contract = ref<ContractDetail | null>(null)
const months = ref<StudentMonths | null>(null)
const loading = ref(false)
const error = ref('')
let seq = 0

async function load() {
  if (access.needsSchool.value) return
  const my = ++seq
  loading.value = true
  error.value = ''
  try {
    const c = await financeApi.contract(id.value)
    if (my !== seq) return
    contract.value = c
    // Oylar ixtiyoriy: xato bo'lsa shartnoma baribir ko'rinadi
    financeApi
      .months(c.studentId, c.academicYearId)
      .then((m) => {
        if (my === seq) months.value = m
      })
      .catch(() => {
        if (my === seq) months.value = null
      })
  } catch (e) {
    if (my === seq) {
      contract.value = null
      error.value = financeErrorMessage(e, t)
    }
  } finally {
    if (my === seq) loading.value = false
  }
}

const recalc = useRecalcPrompt(load)

onMounted(() => void load())
watch(id, () => {
  contract.value = null
  months.value = null
  void load()
})
watch(
  () => access.needsSchool.value,
  () => void load(),
)

const status = computed(() => contract.value?.status)
const charged = computed(
  () =>
    (months.value?.months ?? []).reduce((s, m) => s + m.due, 0) + (months.value?.opening?.due ?? 0),
)
const debt = computed(() => Math.max(0, months.value?.balance ?? 0))
/** Boshlanish oyi joriy oydan oldin bo'lsa: faollashtirishda o'tgan oylar hisoblanadi */
const pastMonths = computed(() => {
  const c = contract.value
  if (!c) return 0
  const [sy, sm] = c.startPeriod.split('-').map(Number) as [number, number]
  const [cy, cm] = todayTashkent().slice(0, 7).split('-').map(Number) as [number, number]
  return Math.max(0, cy * 12 + cm - (sy * 12 + sm))
})
const meta = computed(() => {
  const c = contract.value
  if (!c) return []
  return [
    c.student.className,
    c.number,
    c.feePlanName ? t('finance.contracts.planMeta', { name: c.feePlanName }) : null,
    `${c.startPeriod} → ${c.endPeriod ?? '…'}`,
  ].filter((x): x is string => !!x)
})

// ---- Shartnoma PDF va to'lovchi hujjati ----
async function openPdf() {
  if (!contract.value) return
  try {
    await pdf.open(contract.value.id, contract.value.number)
  } catch (e) {
    toast.error(financeErrorMessage(e, t))
  }
}
const docFields = computed(() => financeSettings.contractFields)
const showPayerDoc = computed(
  () => !!contract.value && (docFields.value.pinfl || docFields.value.passport),
)
const payerMasked = computed(() => contract.value?.payerDoc ?? { pinfl: null, passport: null })
const payerDocOpen = ref(false)
function afterPayerDoc(m: { pinfl: string | null; passport: string | null }) {
  if (contract.value) contract.value = { ...contract.value, payerDoc: m }
  toast.success(t('finance.payerDoc.saved'))
}

// ---- Amallar ----
const amendOpen = ref(false)
const discountOpen = ref(false)
const activateOpen = ref(false)
const activating = ref(false)
const activateError = ref('')
const cancelOpen = ref(false)
const terminateOpen = ref(false)
const revokeTarget = ref<FinanceDiscount | null>(null)

const ref0 = () => contract.value!

async function doActivate() {
  if (activating.value || !contract.value) return
  activating.value = true
  activateError.value = ''
  try {
    const res = await financeApi.activateContract(contract.value.id)
    activateOpen.value = false
    toast.success(t('finance.contract.activated'))
    if ((res.pastMonthsToCharge ?? 0) > 0)
      toast.info(t('finance.contract.chargedPast', { n: res.pastMonthsToCharge ?? 0 }))
    await load()
  } catch (e) {
    activateError.value = financeErrorMessage(e, t)
  } finally {
    activating.value = false
  }
}
const doCancel = (reason: string) => financeApi.cancelContract(ref0().id, reason)
async function afterCancel() {
  toast.success(t('finance.contract.cancelled'))
  cancelOpen.value = false
  await load()
}
let lastResult: { needsRecalc?: boolean } | undefined
const doTerminate = async (reason: string) => {
  lastResult = await financeApi.terminateContract(ref0().id, { reason })
}
async function afterTerminate() {
  toast.success(t('finance.contract.terminated'))
  terminateOpen.value = false
  await load()
  recalc.offer(ref0(), lastResult)
}
async function afterAmend(res: { needsRecalc?: boolean }) {
  toast.success(t('finance.amendment.done'))
  await load()
  recalc.offer(ref0(), res)
}
async function afterDiscount(res: { needsRecalc?: boolean }) {
  toast.success(t('finance.discount.done'))
  await load()
  recalc.offer(ref0(), res)
}
const doRevoke = async (reason: string) => {
  if (!revokeTarget.value) return
  lastResult = await financeApi.revokeDiscount(revokeTarget.value.id, reason)
}
async function afterRevoke() {
  toast.success(t('finance.discount.revoked'))
  revokeTarget.value = null
  await load()
  recalc.offer(ref0(), lastResult)
}
const sortedAmendments = computed(() =>
  [...(contract.value?.amendments ?? [])].sort((a, b) =>
    b.effectiveFrom.localeCompare(a.effectiveFrom),
  ),
)
</script>

<template>
  <div>
    <div class="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <nav
        :aria-label="t('finance.student.breadcrumb')"
        class="flex items-center gap-1 text-sm text-fg-muted"
      >
        <span>{{ t('finance.title') }}</span>
        <ChevronRight class="h-4 w-4" aria-hidden="true" />
        <RouterLink :to="{ name: 'finance-contracts' }" class="hover:text-fg hover:underline">
          {{ t('finance.contracts.title') }}
        </RouterLink>
        <ChevronRight class="h-4 w-4" aria-hidden="true" />
        <span class="font-medium text-fg" aria-current="page">{{ contract?.number ?? '…' }}</span>
      </nav>
      <BaseButton
        variant="secondary"
        :loading="loading"
        data-testid="contract-refresh"
        @click="load"
      >
        <RefreshCw class="h-4 w-4" aria-hidden="true" />
        {{ t('finance.refresh') }}
      </BaseButton>
    </div>

    <FinanceNotices />

    <template v-if="!access.needsSchool.value">
      <EmptyState
        v-if="error && !contract"
        :title="t('finance.contracts.loadFailedOne')"
        :description="error"
      />
      <Skeleton v-else-if="!contract" class="h-48 w-full" />
      <div v-else class="space-y-4">
        <!-- Sarlavha -->
        <div class="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h1 class="text-xl font-semibold text-fg sm:text-2xl" data-testid="contract-title">
                {{ contract.student.fullName }}
              </h1>
              <BaseBadge :tone="statusTone(contract.status)" data-testid="contract-status">
                {{ t(`finance.contractStatus.${contract.status}`) }}
              </BaseBadge>
              <BaseBadge v-if="contract.recalcPendingAt" tone="warning">
                {{ t('finance.recalc.pendingBadge') }}
              </BaseBadge>
            </div>
            <p class="mt-1 flex flex-wrap gap-x-3 text-sm text-fg-muted">
              <span v-for="m in meta" :key="m">{{ m }}</span>
            </p>
          </div>
          <div class="flex flex-wrap gap-2" data-testid="contract-actions">
            <BaseButton
              v-if="status === 'draft' && access.canManageRaw.value"
              :disabled="!access.canManage.value"
              data-testid="act-activate"
              @click="activateOpen = true"
            >
              {{ t('finance.contract.activate') }}
            </BaseButton>
            <BaseButton
              v-if="status === 'active' && access.canManageRaw.value"
              variant="secondary"
              :disabled="!access.canManage.value"
              data-testid="act-amend"
              @click="amendOpen = true"
            >
              {{ t('finance.amendment.open') }}
            </BaseButton>
            <BaseButton
              v-if="status === 'active' && access.isSuperadmin.value"
              variant="secondary"
              :disabled="!access.canDiscount.value"
              data-testid="act-discount"
              @click="discountOpen = true"
            >
              <Plus class="h-4 w-4" aria-hidden="true" />
              {{ t('finance.discount.open') }}
            </BaseButton>
            <BaseButton
              v-if="access.canView.value"
              variant="secondary"
              :loading="pdf.busy.value"
              data-testid="act-pdf"
              @click="openPdf"
            >
              <FileText class="h-4 w-4" aria-hidden="true" />
              {{ t('finance.payerDoc.pdf') }}
            </BaseButton>
            <RouterLink
              :to="{ name: 'finance-student', params: { id: contract.studentId } }"
              data-testid="act-student"
            >
              <BaseButton variant="secondary">{{ t('finance.cash.openStudent') }}</BaseButton>
            </RouterLink>
            <BaseButton
              v-if="status === 'active' && access.canManageRaw.value"
              variant="danger"
              :disabled="!access.canManage.value"
              data-testid="act-terminate"
              @click="terminateOpen = true"
            >
              {{ t('finance.contract.terminate') }}
            </BaseButton>
            <BaseButton
              v-if="status === 'draft' && access.canManageRaw.value"
              variant="danger"
              :disabled="!access.canManage.value"
              data-testid="act-cancel"
              @click="cancelOpen = true"
            >
              {{ t('finance.contract.cancel') }}
            </BaseButton>
          </div>
        </div>

        <p
          v-if="status === 'draft' && pastMonths > 0"
          class="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning-soft p-3 text-sm text-fg"
          data-testid="past-warning"
        >
          <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
          {{ t('finance.contract.pastWarning', { n: pastMonths }) }}
        </p>

        <!-- Qayta hisob kutilmoqda -->
        <div
          v-if="contract.recalcPendingAt"
          class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/40 bg-warning-soft p-3 text-sm"
          role="status"
          data-testid="recalc-banner"
        >
          <p class="text-fg">
            <b>{{ t('finance.recalc.pendingBadge') }}.</b>
            {{ t('finance.recalc.bannerText', { date: formatDate(contract.recalcPendingAt) }) }}
          </p>
          <BaseButton
            v-if="access.canRecalc.value"
            data-testid="recalc-open"
            @click="recalc.review(contract)"
          >
            {{ t('finance.recalc.review') }}
          </BaseButton>
          <span v-else class="text-fg-muted" data-testid="recalc-owner-note">
            {{ t('finance.recalc.ownerNote') }}
          </span>
        </div>

        <!-- Ko'rsatkichlar -->
        <div class="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="contract-kpis">
          <div class="rounded-xl border border-border bg-surface p-3 shadow-card">
            <p class="text-xs text-fg-muted">{{ t('finance.contracts.kpiMonthly') }}</p>
            <p class="mt-1 text-lg font-semibold tabular-nums text-fg">
              {{ formatSom(contract.monthlyAmount) }}
            </p>
          </div>
          <div class="rounded-xl border border-border bg-surface p-3 shadow-card">
            <p class="text-xs text-fg-muted">{{ t('finance.contracts.kpiDiscount') }}</p>
            <p class="mt-1 text-lg font-semibold tabular-nums text-fg">
              {{ contract.currentDiscountPercent }}%
              <span v-if="contract.recalcPendingAt" class="text-xs font-normal text-fg-muted">
                · {{ t('finance.contracts.notApplied') }}
              </span>
            </p>
          </div>
          <div class="rounded-xl border border-border bg-surface p-3 shadow-card">
            <p class="text-xs text-fg-muted">{{ t('finance.contracts.kpiCharged') }}</p>
            <p class="mt-1 text-lg font-semibold tabular-nums text-fg">{{ formatSom(charged) }}</p>
          </div>
          <div class="rounded-xl border border-border bg-surface p-3 shadow-card">
            <p class="text-xs text-fg-muted">{{ t('finance.contracts.kpiDebt') }}</p>
            <p
              class="mt-1 text-lg font-semibold tabular-nums"
              :class="debt > 0 ? 'text-danger' : 'text-fg'"
            >
              {{ formatSom(debt) }}
            </p>
          </div>
        </div>

        <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section class="min-w-0 rounded-xl border border-border bg-surface p-4 shadow-card">
            <h2 class="mb-3 text-base font-semibold text-fg">
              {{ t('finance.student.monthsTitle') }}
            </h2>
            <MonthsTable v-if="months" :data="months" />
            <p v-else class="py-4 text-center text-sm text-fg-muted">
              {{ t('finance.student.monthsEmpty') }}
            </p>
            <p class="mt-3 text-xs text-fg-muted">{{ t('finance.contracts.monthsNote') }}</p>
          </section>

          <div class="space-y-4">
            <section
              v-if="showPayerDoc"
              class="rounded-xl border border-border bg-surface p-4 shadow-card"
              data-testid="payer-doc"
            >
              <div class="mb-2 flex items-center justify-between gap-2">
                <h2 class="text-base font-semibold text-fg">{{ t('finance.payerDoc.title') }}</h2>
                <BaseButton
                  v-if="access.canManageRaw.value && status !== 'cancelled'"
                  variant="secondary"
                  size="sm"
                  :disabled="!access.canManage.value"
                  data-testid="payerdoc-open"
                  @click="payerDocOpen = true"
                >
                  <Pencil class="h-4 w-4" aria-hidden="true" />
                  {{ t('finance.payerDoc.change') }}
                </BaseButton>
              </div>
              <dl class="space-y-1.5 text-sm">
                <div v-if="docFields.pinfl" class="flex justify-between gap-2">
                  <dt class="text-fg-muted">{{ t('finance.payerDoc.pinfl') }}</dt>
                  <dd class="tabular-nums text-fg" data-testid="payerdoc-pinfl-value">
                    {{ payerMasked.pinfl ?? t('finance.payerDoc.empty') }}
                  </dd>
                </div>
                <div v-if="docFields.passport" class="flex justify-between gap-2">
                  <dt class="text-fg-muted">{{ t('finance.payerDoc.passport') }}</dt>
                  <dd class="tabular-nums text-fg" data-testid="payerdoc-passport-value">
                    {{ payerMasked.passport ?? t('finance.payerDoc.empty') }}
                  </dd>
                </div>
              </dl>
            </section>
            <section class="rounded-xl border border-border bg-surface p-4 shadow-card">
              <div class="mb-2 flex items-center justify-between gap-2">
                <h2 class="text-base font-semibold text-fg">
                  {{ t('finance.student.tab.discounts') }}
                </h2>
                <BaseBadge tone="primary">{{ t('finance.discount.superOnlyBadge') }}</BaseBadge>
              </div>
              <DiscountsList
                :items="contract.discounts"
                :can-revoke="access.canDiscount.value"
                @revoke="revokeTarget = $event"
              />
            </section>
            <section class="rounded-xl border border-border bg-surface p-4 shadow-card">
              <h2 class="mb-2 text-base font-semibold text-fg">
                {{ t('finance.amendment.listTitle') }}
              </h2>
              <p
                v-if="sortedAmendments.length === 0"
                class="py-3 text-center text-sm text-fg-muted"
              >
                {{ t('finance.amendment.empty') }}
              </p>
              <ul v-else class="divide-y divide-border" data-testid="amendments-list">
                <li v-for="a in sortedAmendments" :key="a.id" class="py-2.5">
                  <div class="flex items-center justify-between gap-2 text-sm">
                    <b class="text-fg">№{{ a.number }} · {{ a.effectiveFrom }}</b>
                    <span class="tabular-nums text-fg">{{ formatSom(a.monthlyAmount) }}</span>
                  </div>
                  <p class="text-xs text-fg-muted">
                    {{ a.reason }} · {{ formatDate(a.createdAt) }}
                  </p>
                </li>
              </ul>
            </section>
          </div>
        </div>
      </div>
    </template>

    <!-- Faollashtirish -->
    <BaseModal
      :open="activateOpen"
      :title="t('finance.contract.activateTitle')"
      size="sm"
      persistent
      @close="activateOpen = false"
    >
      <p class="text-sm text-fg-muted">{{ t('finance.contract.activateText') }}</p>
      <p v-if="pastMonths > 0" class="mt-2 text-sm text-fg" data-testid="activate-past">
        {{ t('finance.contract.pastWarning', { n: pastMonths }) }}
      </p>
      <p
        v-if="activateError"
        class="mt-3 whitespace-pre-line rounded-lg bg-danger-soft p-3 text-sm text-danger"
        role="alert"
        data-testid="activate-error"
      >
        {{ activateError }}
      </p>
      <template #footer>
        <BaseButton variant="secondary" :disabled="activating" @click="activateOpen = false">
          {{ t('common.cancel') }}
        </BaseButton>
        <BaseButton :loading="activating" data-testid="activate-confirm" @click="doActivate">
          {{ t('finance.contract.activate') }}
        </BaseButton>
      </template>
    </BaseModal>

    <ReverseModal
      :open="cancelOpen"
      :title="t('finance.contract.cancelTitle')"
      :description="contract?.number"
      :confirm-text="t('finance.contract.cancel')"
      :submit="doCancel"
      @close="cancelOpen = false"
      @done="afterCancel"
    />
    <ReverseModal
      :open="terminateOpen"
      :title="t('finance.contract.terminateTitle')"
      :description="contract?.number"
      :confirm-text="t('finance.contract.terminate')"
      :submit="doTerminate"
      @close="terminateOpen = false"
      @done="afterTerminate"
    />
    <ReverseModal
      :open="!!revokeTarget"
      :title="t('finance.discount.revokeTitle')"
      :description="
        revokeTarget ? `${revokeTarget.percent}% · ${contract?.number ?? ''}` : undefined
      "
      :confirm-text="t('finance.discount.revoke')"
      :submit="doRevoke"
      @close="revokeTarget = null"
      @done="afterRevoke"
    />
    <PayerDocModal
      v-if="contract && showPayerDoc"
      :open="payerDocOpen"
      :contract-id="contract.id"
      :contract-number="contract.number"
      :fields="docFields"
      :masked="payerMasked"
      @close="payerDocOpen = false"
      @done="afterPayerDoc"
    />
    <AmendmentModal
      v-if="contract"
      :open="amendOpen"
      :contract-id="contract.id"
      :contract-number="contract.number"
      :current-amount="contract.monthlyAmount"
      @close="amendOpen = false"
      @done="afterAmend"
    />
    <DiscountModal
      v-if="contract"
      :open="discountOpen"
      :contract-id="contract.id"
      :contract-number="contract.number"
      :start-period="contract.startPeriod"
      :end-period="contract.endPeriod"
      @close="discountOpen = false"
      @done="afterDiscount"
    />
    <RecalcModal
      v-if="recalc.target.value"
      :open="recalc.open.value"
      :contract-id="recalc.target.value.id"
      :contract-number="recalc.target.value.number"
      :pending="recalc.target.value.pending"
      @close="recalc.close()"
      @done="recalc.onDone()"
    />
  </div>
</template>
