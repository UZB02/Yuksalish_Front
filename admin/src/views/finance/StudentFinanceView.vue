<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  ChevronRight,
  HandCoins,
  Landmark,
  Printer,
  RefreshCw,
  Undo2,
  UserRound,
} from 'lucide-vue-next'
import { financeApi, type LedgerRow } from '@/api/finance.api'
import { parentsApi } from '@/api/parents.api'
import DiscountsList from '@/components/finance/DiscountsList.vue'
import FinanceNotices from '@/components/finance/FinanceNotices.vue'
import LedgerTable from '@/components/finance/LedgerTable.vue'
import MonthsStrip from '@/components/finance/MonthsStrip.vue'
import MonthsTable from '@/components/finance/MonthsTable.vue'
import OpeningBalanceModal from '@/components/finance/OpeningBalanceModal.vue'
import RecalcModal from '@/components/finance/RecalcModal.vue'
import RefundModal from '@/components/finance/RefundModal.vue'
import ReverseModal from '@/components/finance/ReverseModal.vue'
import StudentBalanceStrip from '@/components/finance/StudentBalanceStrip.vue'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import DropdownMenu, { type DropdownItem } from '@/components/ui/DropdownMenu.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { useFinanceAccess } from '@/composables/useFinanceAccess'
import { usePermission } from '@/composables/usePermission'
import { useRecalcPrompt } from '@/composables/useRecalcPrompt'
import { useReceiptPrint } from '@/composables/useReceiptPrint'
import { useStudentFinance } from '@/composables/useStudentFinance'
import { useToast } from '@/composables/useToast'
import { useFinanceSettingsStore } from '@/stores/financeSettings'
import { financeErrorMessage } from '@/utils/financeErrors'
import { formatDate, initials } from '@/utils/format'
import { formatSom } from '@/utils/money'
import { todayTashkent } from '@/utils/scoring'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const access = useFinanceAccess()
const { can } = usePermission()
const settings = useFinanceSettingsStore()
const { print } = useReceiptPrint()

const studentId = computed(() => String(route.params.id))
const sf = useStudentFinance(studentId)
const recalc = useRecalcPrompt(() => reload())

type Tab = 'ledger' | 'months' | 'discounts'
const TABS: Tab[] = ['ledger', 'months', 'discounts']
const tab = ref<Tab>('ledger')

const balance = computed(() => sf.balance.value?.balance ?? 0)
const advance = computed(() => (balance.value < 0 ? -balance.value : 0))

const contract = computed(() => {
  const list = sf.contracts.value
  const id = sf.months.value?.contractId
  return list.find((c) => c.id === id) ?? list.find((c) => c.status === 'active') ?? list[0] ?? null
})
const period = computed(() => todayTashkent().slice(0, 7))
const discountPercent = computed(() =>
  sf.discounts.value
    .filter((d) => d.status === 'active' && d.periods.includes(period.value))
    .reduce((s, d) => s + d.percent, 0),
)

// students.view bo'lmasa ism/sinf shartnoma javobidan (finance.view bilan keladi)
const displayName = computed(
  () =>
    sf.student.value?.fullName || contract.value?.student?.fullName || t('finance.student.unknown'),
)
const subtitle = computed(() => {
  const parts: string[] = []
  const cls = sf.student.value?.class?.name ?? contract.value?.student?.className
  if (cls) parts.push(cls)
  if (contract.value) parts.push(t('finance.student.contractNo', { no: contract.value.number }))
  if (payerName.value) parts.push(t('finance.student.payer', { name: payerName.value }))
  return parts.join(' · ')
})

// To'lovchi: ota-onalar ruxsati bo'lsa (yo'q bo'lsa jimgina o'tkazib yuboriladi)
const payerName = ref('')
async function loadPayer() {
  payerName.value = ''
  const linkId = contract.value?.payerLinkId
  if (!linkId || !can('parents.manage')) return
  try {
    const res = await parentsApi.forStudent(studentId.value)
    payerName.value = res.parents.find((p) => p.id === linkId)?.parent?.fullName ?? ''
  } catch {
    // ixtiyoriy ma'lumot
  }
}

const loadError = computed(() => (sf.error.value ? financeErrorMessage(sf.error.value, t) : ''))
const ledgerError = computed(() =>
  sf.ledgerError.value ? financeErrorMessage(sf.ledgerError.value, t) : '',
)

async function reload() {
  if (access.needsSchool.value) return
  await sf.load()
  void loadPayer()
}

onMounted(() => {
  void settings.load()
  void reload()
})
watch(studentId, () => {
  sf.clear()
  tab.value = 'ledger'
  void reload()
})
watch(
  () => access.needsSchool.value,
  () => void reload(),
)

// ---- Storno ----
const reverseTarget = ref<LedgerRow | null>(null)
const canReverseRow = (r: LedgerRow) =>
  access.canReverse({
    type: r.type,
    amount: r.amount,
    createdBy: r.createdBy,
    reversed: r.reversed,
    day: r.businessDate ?? todayTashkent(new Date(r.createdAt)),
  })
async function doReverse(reason: string) {
  if (!reverseTarget.value) return
  await financeApi.reverseEntry(reverseTarget.value.id, reason)
}
async function afterReverse() {
  toast.success(t('finance.reverse.done'))
  reverseTarget.value = null
  await reload()
}
const reverseDescription = computed(() => {
  const r = reverseTarget.value
  return r
    ? `${r.receiptNo ?? ''} · ${displayName.value} · ${formatSom(Math.abs(r.amount))} ${t('finance.money.unit')}`
    : undefined
})

// ---- Qaytarish ----
const refundOpen = ref(false)
async function afterRefund() {
  toast.success(t('finance.refund.done'))
  await reload()
}

// ---- Boshlang'ich qoldiq ----
const openingOpen = ref(false)
async function afterOpening(kind: 'create' | 'reverse') {
  toast.success(t(kind === 'create' ? 'finance.opening.saved' : 'finance.opening.reverseDone'))
  await reload()
}

async function printRow(entryId: string, receiptNo: string | null) {
  try {
    await print(entryId, receiptNo)
  } catch (e) {
    toast.error(financeErrorMessage(e, t))
  }
}
const lastReceipt = computed(
  () =>
    sf.ledger.value.find((r) => (r.type === 'payment' || r.type === 'refund') && r.receiptNo) ??
    null,
)

const menuItems = computed<DropdownItem[]>(() => {
  const items: DropdownItem[] = []
  if (can('students.view'))
    items.push({ key: 'profile', label: t('finance.student.openProfile'), icon: UserRound })
  if (lastReceipt.value)
    items.push({ key: 'receipt', label: t('finance.student.printLast'), icon: Printer })
  if (access.canApprove.value)
    items.push({
      key: 'opening',
      label: t('finance.opening.menu'),
      icon: Landmark,
      disabled: access.writeBlocked.value,
    })
  return items
})
function onMenu(key: string) {
  if (key === 'profile')
    void router.push({ name: 'student-profile', params: { id: studentId.value } })
  else if (key === 'receipt' && lastReceipt.value)
    void printRow(lastReceipt.value.id, lastReceipt.value.receiptNo)
  else if (key === 'opening') openingOpen.value = true
}

const payTo = computed(() => ({ name: 'finance-cash', query: { studentId: studentId.value } }))
const tabId = (x: Tab) => `fin-tab-${x}`
function onTabKey(e: KeyboardEvent) {
  const i = TABS.indexOf(tab.value)
  if (e.key === 'ArrowRight') tab.value = TABS[(i + 1) % TABS.length]!
  else if (e.key === 'ArrowLeft') tab.value = TABS[(i - 1 + TABS.length) % TABS.length]!
  else return
  e.preventDefault()
}
</script>

<template>
  <div>
    <!-- Yuqori panel -->
    <div class="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <nav
        :aria-label="t('finance.student.breadcrumb')"
        class="flex items-center gap-1 text-sm text-fg-muted"
      >
        <span>{{ t('finance.title') }}</span>
        <ChevronRight class="h-4 w-4" aria-hidden="true" />
        <RouterLink :to="{ name: 'finance-cash' }" class="hover:text-fg hover:underline">
          {{ t('finance.cash.title') }}
        </RouterLink>
        <ChevronRight class="h-4 w-4" aria-hidden="true" />
        <span class="font-medium text-fg" aria-current="page">{{ displayName }}</span>
      </nav>
      <div class="flex flex-wrap items-center gap-2">
        <BaseButton
          variant="secondary"
          :loading="sf.loading.value"
          data-testid="student-refresh"
          @click="reload"
        >
          <RefreshCw class="h-4 w-4" aria-hidden="true" />
          {{ t('finance.refresh') }}
        </BaseButton>
        <BaseButton
          v-if="access.canApprove.value"
          variant="secondary"
          :disabled="access.writeBlocked.value || advance <= 0"
          :title="advance <= 0 ? t('finance.refund.noAdvance') : undefined"
          data-testid="open-refund"
          @click="refundOpen = true"
        >
          <Undo2 class="h-4 w-4" aria-hidden="true" />
          {{ t('finance.refund.open') }}
        </BaseButton>
        <DropdownMenu
          v-if="menuItems.length"
          :items="menuItems"
          :label="t('finance.student.moreActions')"
          trigger-class="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-surface text-fg-muted hover:bg-surface-muted hover:text-fg"
          trigger-test-id="student-menu"
          @select="onMenu"
        />
        <RouterLink v-if="access.canPay.value" :to="payTo" data-testid="pay-link">
          <BaseButton>
            <HandCoins class="h-4 w-4" aria-hidden="true" />
            {{ t('finance.cash.payTitle') }}
          </BaseButton>
        </RouterLink>
        <BaseButton v-else-if="access.canCash.value" disabled data-testid="pay-link-disabled">
          <HandCoins class="h-4 w-4" aria-hidden="true" />
          {{ t('finance.cash.payTitle') }}
        </BaseButton>
      </div>
    </div>

    <FinanceNotices />

    <template v-if="!access.needsSchool.value">
      <EmptyState
        v-if="loadError && !sf.balance.value"
        :title="t('finance.student.loadFailedTitle')"
        :description="loadError"
      />
      <div v-else class="space-y-4">
        <!-- Sarlavha -->
        <div class="flex items-center gap-4">
          <span
            class="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary-100 text-lg font-semibold text-primary-700"
            aria-hidden="true"
          >
            {{ initials(displayName) }}
          </span>
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h1 class="truncate text-xl font-semibold text-fg sm:text-2xl">{{ displayName }}</h1>
              <BaseBadge
                v-if="sf.student.value"
                :tone="sf.student.value.status === 'active' ? 'success' : 'neutral'"
              >
                {{ t(`students.statuses.${sf.student.value.status}`) }}
              </BaseBadge>
            </div>
            <p class="mt-0.5 text-sm text-fg-muted" data-testid="student-subtitle">
              {{ subtitle }}
            </p>
          </div>
        </div>

        <Skeleton v-if="sf.loading.value && !sf.balance.value" class="h-28 w-full" />
        <template v-else>
          <StudentBalanceStrip
            :balance="balance"
            :months="sf.months.value"
            :contract="contract"
            :discount-percent="discountPercent"
            :recalc-pending="!!contract?.recalcPendingAt"
            :can-review="access.canRecalc.value"
            @review="contract && recalc.review(contract)"
          />

          <section class="rounded-xl border border-border bg-surface p-4 shadow-card">
            <h2 class="mb-3 text-base font-semibold text-fg">
              {{ t('finance.student.monthsTitle') }}
            </h2>
            <MonthsStrip v-if="sf.months.value" :data="sf.months.value" />
          </section>

          <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            <section class="min-w-0 rounded-xl border border-border bg-surface p-4 shadow-card">
              <div
                class="mb-3 flex gap-1 overflow-x-auto border-b border-border"
                role="tablist"
                :aria-label="t('finance.student.tabs')"
                @keydown="onTabKey"
              >
                <button
                  v-for="x in TABS"
                  :id="tabId(x)"
                  :key="x"
                  type="button"
                  role="tab"
                  :aria-selected="tab === x"
                  :aria-controls="`${tabId(x)}-panel`"
                  :tabindex="tab === x ? 0 : -1"
                  class="shrink-0 border-b-2 px-3 py-2 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
                  :class="
                    tab === x
                      ? 'border-primary-600 text-primary-700'
                      : 'border-transparent text-fg-muted hover:text-fg'
                  "
                  :data-testid="`tab-${x}`"
                  @click="tab = x"
                >
                  {{ t(`finance.student.tab.${x}`) }}
                </button>
              </div>
              <div :id="`${tabId(tab)}-panel`" role="tabpanel" :aria-labelledby="tabId(tab)">
                <LedgerTable
                  v-if="tab === 'ledger'"
                  :rows="sf.ledger.value"
                  :meta="sf.ledgerMeta.value"
                  :loading="sf.ledgerLoading.value"
                  :error="ledgerError"
                  :can-reverse="canReverseRow"
                  @page="sf.loadLedger($event)"
                  @reverse="reverseTarget = $event"
                  @print="printRow($event.id, $event.receiptNo)"
                />
                <MonthsTable
                  v-else-if="tab === 'months' && sf.months.value"
                  :data="sf.months.value"
                />
                <DiscountsList v-else-if="tab === 'discounts'" :items="sf.discounts.value" />
              </div>
            </section>

            <aside class="space-y-4" data-testid="student-aside">
              <section class="rounded-xl border border-border bg-surface p-4 shadow-card">
                <h2 class="mb-2 text-base font-semibold text-fg">
                  {{ t('finance.student.contractTitle') }}
                </h2>
                <template v-if="contract">
                  <div class="flex flex-wrap items-center gap-2">
                    <BaseBadge :tone="contract.status === 'active' ? 'success' : 'neutral'">
                      {{ t(`finance.contractStatus.${contract.status}`) }}
                    </BaseBadge>
                    <span class="text-sm font-medium text-fg">№ {{ contract.number }}</span>
                  </div>
                  <dl class="mt-3 space-y-1.5 text-sm">
                    <div class="flex justify-between gap-3">
                      <dt class="text-fg-muted">{{ t('finance.student.contractPeriod') }}</dt>
                      <dd class="text-right text-fg">
                        {{ formatDate(contract.startDate) }} –
                        {{ contract.endDate ? formatDate(contract.endDate) : '…' }}
                      </dd>
                    </div>
                    <div class="flex justify-between gap-3">
                      <dt class="text-fg-muted">{{ t('finance.student.kpiMonthly') }}</dt>
                      <dd class="font-medium tabular-nums text-fg">
                        {{ formatSom(contract.monthlyAmount) }}
                      </dd>
                    </div>
                  </dl>
                  <RouterLink
                    :to="{ name: 'finance-contract', params: { id: contract.id } }"
                    class="mt-3 inline-block text-sm font-medium text-primary-700 hover:underline"
                    data-testid="open-contract"
                  >
                    {{ t('finance.student.openContract') }}
                  </RouterLink>
                </template>
                <p v-else class="text-sm text-fg-muted">{{ t('finance.student.noContract') }}</p>
              </section>
              <section class="rounded-xl border border-border bg-surface p-4 shadow-card">
                <h2 class="mb-2 text-base font-semibold text-fg">
                  {{ t('finance.student.payerTitle') }}
                </h2>
                <p class="text-sm text-fg" data-testid="payer-name">{{ payerName || '—' }}</p>
              </section>
            </aside>
          </div>
        </template>
      </div>
    </template>

    <ReverseModal
      :open="!!reverseTarget"
      :title="t('finance.reverse.title')"
      :description="reverseDescription"
      :confirm-text="t('finance.reverse.confirm')"
      :submit="doReverse"
      @close="reverseTarget = null"
      @done="afterReverse"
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
    <OpeningBalanceModal
      :open="openingOpen"
      :student-id="studentId"
      :student-name="displayName"
      :balance="balance"
      @close="openingOpen = false"
      @done="afterOpening"
    />
    <RefundModal
      :open="refundOpen"
      :student-id="studentId"
      :student-name="displayName"
      :advance="advance"
      @close="refundOpen = false"
      @done="afterRefund"
    />
  </div>
</template>
