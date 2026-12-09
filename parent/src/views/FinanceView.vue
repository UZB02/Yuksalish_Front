<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BottomSheet from '@/components/BottomSheet.vue'
import PageHead from '@/components/PageHead.vue'
import StateBox from '@/components/StateBox.vue'
import { dayMonth, toYmd } from '@/lib/dates'
import { apiBlob, apiPage, isNotFound } from '@/lib/http'
import { useChildLoad } from '@/lib/load'
import { daysUntil, fmtNum, fmtSum, periodMonth } from '@/lib/money'
import type { FinanceData, FinanceMonth, FinancePayment, MonthStatus } from '@/lib/types'
import { kids } from '@/stores/children'

const { t } = useI18n()
const { data, loading, error, hidden, reload } = useChildLoad<FinanceData>(
  (id) => `/parent/children/${id}/finance`,
  { section: 'finance' },
)

const tab = ref<'months' | 'payments'>('months')
const bal = computed(() => data.value?.balance ?? 0)
const asOf = computed(() => (data.value?.asOf ? dayMonth(data.value.asOf, t) : ''))

// ---- Chegirmalar
const discounts = computed(() =>
  (data.value?.discounts ?? []).map((d) => ({
    ...d,
    kindText: t(`finance.kind.${d.kind}`),
    range:
      d.fromPeriod && d.toPeriod
        ? t('finance.discountRange', {
            from: periodMonth(d.fromPeriod, t),
            to: periodMonth(d.toPeriod, t),
          })
        : '',
  })),
)
const monthly = computed(() => {
  const m = data.value?.monthly
  return m && m.gross !== m.net ? m : null
})

// ---- Keyingi to'lov
const nextLeft = computed(() => {
  const n = data.value?.next
  if (!n) return null
  const d = daysUntil(n.dueDate, toYmd(data.value?.asOf ?? n.dueDate))
  return d
})

// ---- Oylar
const firstYear = computed(() => data.value?.months[0]?.period.slice(0, 4))
const monthLabel = (m: FinanceMonth) => {
  const short = periodMonth(m.period, t).slice(0, 3)
  return m.period.slice(0, 4) === firstYear.value ? short : `${short} ${m.period.slice(2, 4)}`
}
const left = (m: FinanceMonth) => Math.max(0, m.due - m.paid)
const MCLASS: Record<MonthStatus, string> = {
  paid: 'bg-ok/15',
  partial: 'bg-warn/15',
  debt: 'bg-bad/15',
  current: 'bg-brand-soft text-brand',
  future: 'bg-muted text-fg-soft',
  none: 'bg-muted text-fg-soft',
}
function monthSub(m: FinanceMonth): string {
  switch (m.status) {
    case 'paid':
      return t('finance.paid')
    case 'partial':
      return t('finance.partialLeft', { amount: fmtNum(left(m)) })
    case 'debt':
      return fmtNum(left(m))
    case 'current':
      return left(m) > 0 ? fmtNum(left(m)) : t('finance.current')
    case 'future':
      return t('finance.future')
    default:
      return t('finance.none')
  }
}
const sel = ref<FinanceMonth | null>(null)
const sheetRows = computed(() => {
  const m = sel.value
  if (!m) return []
  const rows: { k: string; v: string; strong?: boolean }[] = []
  if (m.gross != null) rows.push({ k: 'gross', v: fmtSum(m.gross, t) })
  if (m.discount) rows.push({ k: 'discountAmount', v: `−${fmtSum(m.discount, t)}` })
  rows.push({ k: 'due', v: fmtSum(m.due, t), strong: true })
  rows.push({ k: 'paidAmount', v: fmtSum(m.paid, t) })
  rows.push({ k: 'left', v: fmtSum(left(m), t), strong: true })
  return rows
})

// ---- To'lovlar (sahifalab)
const LIMIT = 20
const pays = ref<FinancePayment[]>([])
const payPage = ref(0)
const payPages = ref(1)
const payLoading = ref(false)
const payMore = ref(false)
const payError = ref(false)
const payLoaded = ref(false)
let paySeq = 0

async function loadPayments(page = 1) {
  const id = kids.currentId
  if (!id) return
  const mine = ++paySeq
  if (page === 1) payLoading.value = true
  else payMore.value = true
  payError.value = false
  try {
    const r = await apiPage<{ items: FinancePayment[] }, { page: number; totalPages: number }>(
      `/parent/children/${id}/finance/payments?page=${page}&limit=${LIMIT}`,
    )
    if (mine !== paySeq) return
    pays.value = page === 1 ? r.data.items : [...pays.value, ...r.data.items]
    payPage.value = r.meta.page
    payPages.value = r.meta.totalPages
    payLoaded.value = true
  } catch {
    if (mine === paySeq) payError.value = true
  } finally {
    if (mine === paySeq) {
      payLoading.value = false
      payMore.value = false
    }
  }
}
function pickTab(v: 'months' | 'payments') {
  tab.value = v
  if (v === 'payments' && !payLoaded.value && !payLoading.value) void loadPayments(1)
}
watch(
  () => kids.currentId,
  () => {
    paySeq++
    pays.value = []
    payPage.value = 0
    payPages.value = 1
    payLoaded.value = false
    payLoading.value = false
    payMore.value = false
    payError.value = false
    sel.value = null
    if (tab.value === 'payments') void loadPayments(1)
  },
)
onBeforeUnmount(() => {
  paySeq++
})

const payDate = (p: FinancePayment) => {
  const d = toYmd(p.date)
  return `${dayMonth(d, t)} ${d.slice(0, 4)}`
}
const payMeta = (p: FinancePayment) =>
  [
    payDate(p),
    p.method ? t(`finance.method.${p.method}`) : '',
    p.receiptNo ? t('finance.receiptNo', { no: p.receiptNo }) : '',
  ]
    .filter(Boolean)
    .join(' · ')

// ---- PDF: Authorization bilan fetch -> blob -> yuklab olish (iOS uchun ham shu yo'l)
function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
const pdfBusy = ref('')
const pdfError = ref(false)
async function downloadReceipt(p: FinancePayment) {
  if (pdfBusy.value) return
  pdfBusy.value = p.id
  pdfError.value = false
  try {
    const blob = await apiBlob(`/parent/children/${kids.currentId}/finance/receipts/${p.id}`)
    saveBlob(blob, `kvitansiya-${p.receiptNo ?? p.id}.pdf`)
  } catch {
    pdfError.value = true
  } finally {
    pdfBusy.value = ''
  }
}

// ---- Shartnoma PDF: 404 = faol shartnoma yo'q
const contractBusy = ref(false)
const contractMsg = ref<'' | 'none' | 'error'>('')
async function downloadContract() {
  if (contractBusy.value || !kids.currentId) return
  contractBusy.value = true
  contractMsg.value = ''
  try {
    const blob = await apiBlob(`/parent/children/${kids.currentId}/finance/contract.pdf`)
    saveBlob(blob, `shartnoma-${data.value?.contract?.number ?? 'shartnoma'}.pdf`)
  } catch (e) {
    contractMsg.value = isNotFound(e) ? 'none' : 'error'
  } finally {
    contractBusy.value = false
  }
}
watch(
  () => kids.currentId,
  () => {
    contractMsg.value = ''
  },
)
</script>

<template>
  <div class="space-y-4">
    <PageHead :title="t('menu.finance')" back />

    <StateBox :loading="loading && !data" :error="error" :hidden="hidden" @retry="reload">
      <template v-if="data">
        <section class="card space-y-3" :aria-label="t('menu.finance')" data-testid="fin-balance">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="text-sm text-fg-soft">
                {{
                  bal > 0 ? t('finance.debt') : bal < 0 ? t('finance.advance') : t('finance.noDebt')
                }}
              </p>
              <p
                class="text-3xl font-bold tabular-nums"
                :class="bal > 0 ? 'text-bad' : bal < 0 ? 'text-ok' : ''"
              >
                {{ bal < 0 ? '+ ' : '' }}{{ fmtNum(bal) }}
              </p>
              <p class="text-sm text-fg-soft">
                {{ t('finance.sum')
                }}<template v-if="asOf"> · {{ t('finance.asOf', { date: asOf }) }}</template>
              </p>
            </div>
            <span
              v-if="discounts.length === 1"
              class="shrink-0 rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand"
              >−{{ discounts[0].percent }}%</span
            >
          </div>

          <ul
            v-if="discounts.length"
            class="space-y-1 text-sm text-fg-soft"
            data-testid="fin-discounts"
          >
            <li v-for="(d, i) in discounts" :key="i">
              {{ t('finance.discountLine', { percent: d.percent, kind: d.kindText }) }}
              <span v-if="d.range" class="block text-xs">{{ d.range }}</span>
            </li>
          </ul>
          <p v-if="monthly || data.contract" class="text-sm text-fg-soft">
            <template v-if="monthly"
              >{{ t('finance.monthly') }}: <s class="tabular-nums">{{ fmtNum(monthly.gross) }}</s> →
              <b class="tabular-nums text-fg">{{ fmtSum(monthly.net, t) }}</b></template
            >
            <template v-if="monthly && data.contract"> · </template>
            <template v-if="data.contract">{{
              t('finance.contract', { n: data.contract.number })
            }}</template>
          </p>

          <div v-if="data.contract" class="space-y-1" data-testid="fin-contract-pdf">
            <button
              type="button"
              class="btn-ghost min-h-11 w-full text-sm"
              :disabled="contractBusy"
              :aria-label="t('finance.contractPdfFor')"
              data-testid="fin-contract-btn"
              @click="downloadContract"
            >
              {{ t('finance.contractPdf') }}
            </button>
            <p
              v-if="contractMsg"
              :class="contractMsg === 'error' ? 'err' : 'text-sm text-fg-soft'"
              role="alert"
              data-testid="fin-contract-msg"
            >
              {{
                contractMsg === 'none' ? t('finance.contractPdfNo') : t('finance.contractPdfError')
              }}
            </p>
          </div>

          <div v-if="data.next" class="rounded-2xl bg-muted px-3 py-2.5" data-testid="fin-next">
            <p class="text-sm text-fg-soft">{{ t('finance.next') }}</p>
            <p class="font-semibold tabular-nums">
              {{ periodMonth(data.next.period, t) }} · {{ fmtSum(data.next.amount, t) }}
            </p>
            <p
              class="text-sm"
              :class="nextLeft != null && nextLeft < 0 ? 'text-bad' : 'text-fg-soft'"
            >
              {{ t('finance.dueBy', { date: dayMonth(data.next.dueDate, t) }) }}
            </p>
          </div>
          <p
            v-if="data.overdue > 0"
            class="text-sm font-semibold text-bad"
            data-testid="fin-overdue"
          >
            {{ t('finance.overdue', { amount: fmtSum(data.overdue, t) }) }}
          </p>
        </section>

        <div class="seg" role="tablist" :aria-label="t('finance.tabs')">
          <button
            v-for="k in ['months', 'payments'] as const"
            :key="k"
            type="button"
            role="tab"
            class="seg-btn"
            :class="{ 'seg-on': tab === k }"
            :aria-selected="tab === k"
            :data-testid="`fin-tab-${k}`"
            @click="pickTab(k)"
          >
            {{ t(`finance.${k}`) }}
          </button>
        </div>

        <template v-if="tab === 'months'">
          <ul v-if="data.months.length" class="grid grid-cols-3 gap-2" data-testid="fin-months">
            <li v-for="m in data.months" :key="m.period">
              <button
                v-if="m.status !== 'none'"
                type="button"
                class="block min-h-14 w-full rounded-2xl px-2.5 py-2 text-left text-xs"
                :class="MCLASS[m.status]"
                :aria-label="`${periodMonth(m.period, t)} ${m.period.slice(0, 4)}: ${t(`finance.status.${m.status}`)}`"
                :data-status="m.status"
                @click="sel = m"
              >
                <b class="block text-[13px]">{{ monthLabel(m) }}</b>
                <span class="tabular-nums">{{ monthSub(m) }}</span>
              </button>
              <span
                v-else
                class="block min-h-14 rounded-2xl px-2.5 py-2 text-xs"
                :class="MCLASS.none"
                data-status="none"
              >
                <b class="block text-[13px]">{{ monthLabel(m) }}</b>
                {{ monthSub(m) }}
              </span>
            </li>
          </ul>
          <p v-if="data.months.length" class="text-sm text-fg-soft">
            {{ t('finance.monthsHint') }}
          </p>
          <p v-else class="text-sm text-fg-soft" data-testid="fin-no-months">
            {{ t('finance.noMonths') }}
          </p>
          <div v-if="data.opening" class="card text-sm text-fg-soft" data-testid="fin-opening">
            {{ t('finance.opening') }}:
            <b class="tabular-nums text-fg">{{
              fmtSum(data.opening.due - data.opening.paid, t)
            }}</b>
          </div>
        </template>

        <template v-else>
          <StateBox
            :loading="payLoading && !pays.length"
            :error="payError && !pays.length"
            :empty="payLoaded && !pays.length"
            :empty-text="t('finance.noPayments')"
            @retry="loadPayments(1)"
          >
            <ul class="card divide-y divide-line p-0 px-1" data-testid="fin-payments">
              <li
                v-for="p in pays"
                :key="p.id"
                class="row"
                :data-reversed="p.reversed ? 'true' : undefined"
              >
                <span class="min-w-0 flex-1">
                  <span
                    class="block font-bold tabular-nums"
                    :class="p.reversed ? 'text-fg-soft line-through' : ''"
                    >{{ p.kind === 'refund' ? '−' : '' }}{{ fmtSum(p.amount, t) }}</span
                  >
                  <span class="block text-sm text-fg-soft">{{ payMeta(p) }}</span>
                </span>
                <span
                  v-if="p.reversed"
                  class="shrink-0 rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-fg-soft"
                  >{{ t('finance.reversed') }}</span
                >
                <span
                  v-else-if="p.kind === 'refund'"
                  class="shrink-0 rounded-full bg-warn/15 px-2.5 py-1 text-xs font-semibold text-warn"
                  data-testid="fin-refund"
                  >{{ t('finance.refund') }}</span
                >
                <button
                  v-if="p.hasReceipt"
                  type="button"
                  class="btn-ghost min-h-11 shrink-0 px-3 text-sm"
                  :disabled="pdfBusy === p.id"
                  :aria-label="t('finance.pdfFor')"
                  data-testid="fin-pdf"
                  @click="downloadReceipt(p)"
                >
                  {{ t('finance.pdf') }}
                </button>
              </li>
            </ul>
            <p v-if="pdfError" class="err" role="alert">{{ t('finance.pdfError') }}</p>
            <p v-if="payError && pays.length" class="err" role="alert">{{ t('err.generic') }}</p>
            <button
              v-if="payPage < payPages"
              type="button"
              class="btn-ghost w-full"
              :disabled="payMore"
              data-testid="fin-more"
              @click="loadPayments(payPage + 1)"
            >
              {{ t('finance.loadMore') }}
            </button>
          </StateBox>
        </template>
      </template>
    </StateBox>

    <BottomSheet
      :open="!!sel"
      :title="sel ? `${periodMonth(sel.period, t)} ${sel.period.slice(0, 4)}` : ''"
      @close="sel = null"
    >
      <template v-if="sel">
        <p class="mb-2 text-sm text-fg-soft">
          {{ t(`finance.status.${sel.status}`) }} · {{ t('finance.deadline') }}:
          {{ dayMonth(sel.dueDate, t) }}
        </p>
        <ul class="divide-y divide-line" data-testid="fin-sheet">
          <li v-for="r in sheetRows" :key="r.k" class="flex justify-between gap-3 py-2.5">
            <span class="text-fg-soft">{{ t(`finance.${r.k}`) }}</span>
            <span class="tabular-nums" :class="r.strong ? 'font-bold' : ''">{{ r.v }}</span>
          </li>
        </ul>
      </template>
    </BottomSheet>
  </div>
</template>
