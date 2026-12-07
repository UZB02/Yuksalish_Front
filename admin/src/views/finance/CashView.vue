<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  financeApi,
  type DailyPayment,
  type DailyReport,
  type FinanceStudentHit,
} from '@/api/finance.api'
import { studentsApi } from '@/api/students.api'
import CloseDayModal from '@/components/finance/CloseDayModal.vue'
import FinanceNotices from '@/components/finance/FinanceNotices.vue'
import PaymentCard from '@/components/finance/PaymentCard.vue'
import ReceivedBanner from '@/components/finance/ReceivedBanner.vue'
import ReverseModal from '@/components/finance/ReverseModal.vue'
import TodayPanel from '@/components/finance/TodayPanel.vue'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useCashierPayment } from '@/composables/useCashierPayment'
import { useFinanceAccess } from '@/composables/useFinanceAccess'
import { useReceiptPrint } from '@/composables/useReceiptPrint'
import { useToast } from '@/composables/useToast'
import { useFinanceSettingsStore } from '@/stores/financeSettings'
import { financeErrorMessage } from '@/utils/financeErrors'
import { formatDayMonth } from '@/utils/format'
import { formatSom } from '@/utils/money'
import { todayTashkent } from '@/utils/scoring'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const access = useFinanceAccess()
const settings = useFinanceSettingsStore()
const { print, printing } = useReceiptPrint()

const report = ref<DailyReport | null>(null)
const reportLoading = ref(false)
const reportError = ref('')

async function loadReport() {
  if (access.needsSchool.value || !access.canDaily.value) return
  reportLoading.value = true
  reportError.value = ''
  try {
    report.value = await financeApi.dailyReport()
  } catch (e) {
    reportError.value = financeErrorMessage(e, t)
  } finally {
    reportLoading.value = false
  }
}

const pay = useCashierPayment({ onPaid: () => void loadReport() })

const blockedReason = computed(() => {
  if (access.needsSchool.value) return t('finance.needsSchool')
  if (access.financeOff.value) return t('finance.disabled.banner')
  if (!access.canCash.value) return t('finance.cash.noCashPermission')
  return null
})

// ---- Kassa kuni ----
const myCashier = computed(
  () => report.value?.cashiers.find((c) => c.cashierId === access.userId.value) ?? null,
)
const dayClosed = computed(() => myCashier.value?.cashDay?.status === 'closed')
const dayDate = computed(() => formatDayMonth(report.value?.date ?? todayTashkent()))
/** Kutilgan naqd: jurnaldan (kassirning shu kungi naqd yozuvlari) */
const expectedCash = computed(
  () =>
    myCashier.value?.cashDay?.expectedCash ??
    myCashier.value?.methods.find((m) => m.method === 'cash')?.net ??
    0,
)
const closeOpen = ref(false)
async function closeDay(countedCash: number, note: string | null) {
  await financeApi.closeCashDay({ countedCash, ...(note ? { note } : {}) })
  toast.success(t('finance.closeDay.done'))
  await loadReport()
}

// ---- Storno ----
const reverseTarget = ref<DailyPayment | null>(null)
const dayOf = (iso: string) => todayTashkent(new Date(iso))
const canReverse = (p: DailyPayment) =>
  access.canReverse({
    type: p.type,
    amount: p.amount,
    createdBy: p.createdBy,
    reversed: p.reversed,
    day: dayOf(p.time),
  })
async function doReverse(reason: string) {
  const target = reverseTarget.value
  if (!target) return
  await financeApi.reverseEntry(target.id, reason)
  // Storno qilingan to'lov haqidagi "qabul qilindi" xabari endi noto'g'ri
  if (pay.received.value?.entryId === target.id) pay.received.value = null
}
async function afterReverse() {
  toast.success(t('finance.reverse.done'))
  reverseTarget.value = null
  await loadReport()
}

async function printReceipt(entryId: string, receiptNo: string | null) {
  try {
    await print(entryId, receiptNo)
  } catch (e) {
    toast.error(financeErrorMessage(e, t))
  }
}
function openStudent(p: DailyPayment) {
  void router.push({ name: 'finance-student', params: { id: p.studentId } })
}

// ---- Oldindan tanlash: /finance/cash?studentId=... ----
async function preselect(studentId: string) {
  if (!access.canSearch.value || access.needsSchool.value) return
  let hit: FinanceStudentHit | undefined
  try {
    const st = await studentsApi.get(studentId)
    hit = (await financeApi.search(st.fullName, 10)).find((s) => s.studentId === studentId)
  } catch {
    // o'quvchilar ruxsati yo'q bo'lishi mumkin: shartnoma va qoldiq orqali
  }
  if (!hit) {
    try {
      const [bal, contracts] = await Promise.all([
        financeApi.balance(studentId),
        financeApi.contracts({ studentId, status: 'active' }),
      ])
      const c = contracts.items[0]
      hit = {
        studentId,
        fullName: t('finance.cash.unknownStudent'),
        className: '',
        balance: bal.balance,
        activeContract: c
          ? { id: c.id, number: c.number, monthlyAmount: c.monthlyAmount, discountPercent: 0 }
          : null,
      }
    } catch (e) {
      toast.error(financeErrorMessage(e, t))
      return
    }
  }
  if (!hit.activeContract) {
    toast.error(t('finance.cash.noActiveContract'))
    return
  }
  pay.selectStudent(hit)
}

onMounted(() => {
  void settings.load()
  void loadReport()
  const id = route.query.studentId
  if (typeof id === 'string' && id) void preselect(id)
})
// Superadmin maktabni almashtirsa: yangi maktab ma'lumoti
watch(
  () => access.needsSchool.value,
  () => {
    report.value = null
    pay.reset()
    void loadReport()
  },
)
</script>

<template>
  <div>
    <PageHeader :title="t('finance.cash.title')" :description="t('finance.cash.description')">
      <template #actions>
        <BaseBadge
          v-if="!access.needsSchool.value && report"
          :tone="dayClosed ? 'neutral' : 'success'"
          class="self-center !px-3 !py-1.5"
          data-testid="cashday-chip"
        >
          {{ dayClosed ? t('finance.cash.dayClosed') : t('finance.cash.dayOpen') }} · {{ dayDate }}
        </BaseBadge>
        <BaseButton
          v-if="access.canCash.value || access.canApprove.value"
          variant="secondary"
          :disabled="!access.canCloseDay.value || dayClosed"
          data-testid="close-day"
          @click="closeOpen = true"
        >
          {{ t('finance.closeDay.open') }}
        </BaseButton>
      </template>
    </PageHeader>

    <FinanceNotices />

    <div v-if="!access.needsSchool.value" class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
      <div class="space-y-4">
        <ReceivedBanner
          v-if="pay.received.value"
          :received="pay.received.value"
          :printing="!!printing"
          @print="printReceipt(pay.received.value!.entryId, pay.received.value!.receiptNo)"
          @close="pay.dismissReceived()"
        />
        <PaymentCard :pay="pay" :blocked-reason="blockedReason" />
      </div>
      <TodayPanel
        v-if="access.canDaily.value"
        :report="report"
        :loading="reportLoading"
        :error="reportError"
        :can-reverse="canReverse"
        :can-open-student="access.canView.value"
        @refresh="loadReport"
        @print="printReceipt($event.id, $event.receiptNo)"
        @student="openStudent"
        @reverse="reverseTarget = $event"
      />
    </div>

    <ReverseModal
      :open="!!reverseTarget"
      :title="t('finance.reverse.title')"
      :description="
        reverseTarget
          ? `${reverseTarget.receiptNo ?? ''} · ${reverseTarget.studentName ?? ''} · ${formatSom(reverseTarget.amount)} ${t('finance.money.unit')}`
          : undefined
      "
      :confirm-text="t('finance.reverse.confirm')"
      :submit="doReverse"
      @close="reverseTarget = null"
      @done="afterReverse"
    />
    <CloseDayModal
      :open="closeOpen"
      :expected-cash="expectedCash"
      :submit="closeDay"
      @close="closeOpen = false"
    />
  </div>
</template>
