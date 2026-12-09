import { downloadFile } from './download'
import { http, getData, getPage, sendData } from './http'
import type { ApiSuccess, Paginated } from './types'

/** Moliya (/api/v1/finance). Pul = butun so'm. Qoldiq: musbat = qarz, manfiy = avans. */
export type PayMethod = 'cash' | 'card_terminal' | 'bank'
export type LedgerType =
  'charge' | 'discount' | 'payment' | 'refund' | 'adjustment' | 'opening_balance' | 'reversal'
export type LedgerMethod = PayMethod | 'click' | 'payme' | 'transfer'

export interface FinanceStudentHit {
  studentId: string
  fullName: string
  className: string
  /** musbat = qarz, manfiy = avans */
  balance: number
  activeContract: {
    id: string
    number: string
    monthlyAmount: number
    /** Joriy oy uchun chegirma foizi (0..100) */
    discountPercent: number
  } | null
}

export interface FinanceBalance {
  studentId: string
  balance: number
  lastEntryId: string | null
  updatedAt: string | null
  /** Faol boshlang'ich qoldiq yozuvi (yo'q bo'lsa null) */
  activeOpening?: LedgerRow | null
}

export interface LedgerEntry {
  id: string
  studentId: string
  contractId: string | null
  type: LedgerType
  /** Ishorali: qarz oshirsa musbat (hisoblash), to'lov manfiy */
  amount: number
  period: string | null
  method: LedgerMethod | null
  receiptNo: string | null
  idempotencyKey: string | null
  reversesId: string | null
  reversedById: string | null
  reversed: boolean
  note: string | null
  createdBy: string | null
  actorType: 'user' | 'system'
  actorRole: 'superadmin' | 'school_admin' | null
  businessDate: string | null
  createdAt: string
}

export interface LedgerRow extends LedgerEntry {
  /** Shu yozuvdan keyingi qoldiq */
  balanceAfter: number
  createdByName: string | null
}

/** POST /payments, /refunds javobi: yozuv + joriy qoldiq */
export interface CashResult extends LedgerEntry {
  balance: number
}

export type MonthStatus = 'paid' | 'partial' | 'debt' | 'current' | 'future' | 'none'
export interface MonthRow {
  period: string
  due: number
  paid: number
  status: MonthStatus
  dueDate: string
}
export interface StudentMonths {
  contractId: string | null
  months: MonthRow[]
  opening: { due: number; paid: number } | null
  advance: number
  balance: number
}

export type ContractStatus = 'draft' | 'active' | 'terminated' | 'cancelled'
export interface FinanceContract {
  id: string
  studentId: string
  academicYearId: string
  number: string
  feePlanId: string | null
  monthlyAmount: number
  startDate: string
  endDate: string | null
  startPeriod: string
  endPeriod: string | null
  status: ContractStatus
  payerLinkId: string | null
  signedAt: string | null
  terminatedAt: string | null
  terminationReason: string | null
  createdAt: string
  /** Qayta hisob kutilmoqda belgisi (ro'yxat/tafsilot javobida) */
  recalcPendingAt?: string | null
  /** Ro'yxat/tafsilot javobida: ism/sinf finance.view bilan (students.view shart emas) */
  student?: { id: string; fullName: string; className: string | null }
}

export interface FeePlan {
  id: string
  academicYearId: string
  name: string
  classIds: string[]
  classes: { id: string; name: string }[]
  gradeLevels: number[]
  monthlyAmount: number
  dueDay: number | null
  isActive: boolean
}
export interface FeePlanBody {
  academicYearId?: string
  name?: string
  classIds?: string[]
  gradeLevels?: number[]
  monthlyAmount?: number
  dueDay?: number | null
  isActive?: boolean
}

/** GET /finance/contracts elementi */
export interface ContractListItem {
  id: string
  number: string
  studentId: string
  student: { id: string; fullName: string; className: string | null }
  academicYearId?: string
  feePlanId: string | null
  feePlanName: string | null
  monthlyAmount: number
  startPeriod: string
  endPeriod: string | null
  startDate: string
  endDate: string | null
  status: ContractStatus
  currentDiscountPercent: number
  recalcPendingAt: string | null
  payerLinkId: string | null
  signedAt: string | null
  terminatedAt: string | null
  terminationReason: string | null
}
export interface ContractAmendment {
  id: string
  number: string
  effectiveFrom: string
  monthlyAmount: number
  reason: string
  createdAt: string
}
/** To'lovchi hujjati: faqat maska (`****1234`, `AA*****67`), qiymat yo'q bo'lsa null */
export interface PayerDocMasked {
  pinfl: string | null
  passport: string | null
}
/** null = o'chirish; kalit berilmasa o'zgarmaydi */
export interface PayerDocBody {
  pinfl?: string | null
  passport?: string | null
}
export interface ContractDetail extends ContractListItem {
  amendments: ContractAmendment[]
  discounts: FinanceDiscount[]
  payerDoc?: PayerDocMasked
}
export interface ContractListParams {
  q?: string
  classId?: string
  status?: ContractStatus
  academicYearId?: string
  recalcPending?: boolean
  page?: number
  limit?: number
}
export interface ContractCreateBody {
  studentId: string
  academicYearId: string
  feePlanId?: string | null
  monthlyAmount?: number
  startDate: string
  endDate?: string | null
  payerLinkId?: string | null
}
/** needsRecalc: o'tgan oylar summasi o'zgardi, qayta hisob tasdig'i kerak */
export interface NeedsRecalc {
  needsRecalc?: boolean
}
export type ContractCreateResult = ContractListItem & { pastMonthsToCharge?: number }
export type ContractActivateResult = ContractListItem & {
  charged?: number
  pastMonthsToCharge?: number
}
export interface RecalcRow {
  period: string
  currentNet: number
  newNet: number
  delta: number
}
export interface RecalcPreview {
  rows: RecalcRow[]
  months: number
  total: number
  absTotal: number
  threshold: number
  requiresSuperadmin: boolean
}
export interface RecalcResult {
  applied: boolean
  idempotent: boolean
  total: number
  entries: number
}
export interface DiscountCreateBody {
  contractId: string
  percent: number
  periods: string[]
  kind: DiscountKind
  reason: string
}

export type DiscountKind = 'sibling' | 'staff_child' | 'achievement' | 'social' | 'other'
export interface FinanceDiscount {
  id: string
  contractId: string
  studentId: string
  percent: number
  periods: string[]
  kind: DiscountKind
  reason: string
  status: 'active' | 'revoked'
  approvedBy: string | null
  revokedBy: string | null
  revokedAt: string | null
  revokeReason: string | null
  createdAt: string
}

export interface CashDay {
  id: string
  cashierId: string
  date: string
  status: 'open' | 'closed'
  cashIn: number
  cashOut: number
  entryCount: number
  expectedCash: number
  countedCash: number | null
  diff: number | null
  note: string | null
  closedAt: string | null
  closedBy: string | null
  reopenedAt: string | null
  reopenedBy: string | null
  reopenReason: string | null
  version: number
}

interface Bucket {
  count: number
  sum: number
}
export interface DailyTotals {
  payments: Bucket
  reversals: Bucket & { paymentsSum: number; refundsSum: number }
  refunds: Bucket
  /** Pul kirimi - chiqimi */
  net: number
}
export interface DailyCashier {
  cashierId: string
  cashierName: string | null
  methods: ({ method: string } & DailyTotals)[]
  total: DailyTotals
  cashDay: {
    id: string
    status: 'open' | 'closed'
    expectedCash: number
    expectedCashAtClose: number | null
    countedCash: number | null
    diff: number | null
  } | null
}
export interface DailyPayment {
  id: string
  type: 'payment' | 'refund'
  receiptNo: string | null
  time: string
  method: string | null
  /** Modul (musbat) */
  amount: number
  studentId: string
  studentName: string | null
  reversed: boolean
  createdBy: string | null
  createdByName: string | null
}
export interface DailyReport {
  date: string
  cashiers: DailyCashier[]
  total: DailyTotals
  payments: DailyPayment[]
  paymentsTruncated: boolean
}

/** F3.4 hisobotlar */
export interface MonthlyRow {
  period: string
  charged: number
  /** Chegirma (musbat) */
  discount: number
  /** Tuzatish (ishorali) */
  adjustment: number
  accrualNet: number
  collected: number
  byMethod: Record<LedgerMethod, number>
  refunds: number
  netCollected: number
}
export interface MonthlyReport {
  from: string
  to: string
  months: MonthlyRow[]
  totals: Omit<MonthlyRow, 'period'>
}
export interface ClassReportRow {
  classId: string | null
  className: string
  studentsCount: number
  charged: number
  discount: number
  paid: number
  debt: number
  overdue: number
  advance: number
  collectionRate: number | null
}
export interface ClassesReport {
  academicYearId: string
  academicYearName: string
  startDate: string
  endDate: string
  classes: ClassReportRow[]
  totals: Omit<ClassReportRow, 'classId' | 'className'>
}
export interface DiscountReportItem {
  id: string
  studentId: string
  studentName: string
  className: string | null
  contractId: string
  contractNumber: string
  percent: number
  periods: string[]
  kind: DiscountKind
  reason: string | null
  status: 'active' | 'revoked'
  approvedByName: string | null
  createdAt: string
  givenAmount: number
  shared: boolean
}
export interface DiscountsReport {
  academicYearId: string
  academicYearName: string
  basis: string
  items: DiscountReportItem[]
  byKind: { kind: DiscountKind; count: number; givenAmount: number }[]
  totals: { count: number; givenAmount: number }
}
export interface DiscountsReportParams {
  academicYearId?: string
  kind?: DiscountKind
  status?: 'active' | 'revoked'
}

export interface PaymentBody {
  studentId: string
  amount: number
  method: PayMethod
  idempotencyKey: string
  note?: string
  confirmDuplicate?: boolean
}
export interface RefundBody {
  studentId: string
  amount: number
  method: PayMethod
  reason: string
  idempotencyKey: string
}
export interface CashDayCloseBody {
  date?: string
  countedCash: number
  note?: string
}

export type DebtorStudentStatus = 'active' | 'transferred' | 'graduated'
export interface DebtorItem {
  studentId: string
  fullName: string
  className: string
  classId: string
  studentStatus: DebtorStudentStatus
  payerName: string | null
  /** Jami qarz (butun so'm) */
  balance: number
  /** Muddati o'tgan qismi */
  overdue: number
  /** Eng eski kechikkan oy YYYY-MM */
  oldestOverduePeriod: string | null
  /** Joriy oy to'lov muddati kuni (backend bermasa — noma'lum) */
  dueDay?: number | null
}
export interface DebtorsTotals {
  count: number
  sum: number
  overdueSum: number
}
export interface DebtorsParams {
  classId?: string
  status?: 'all' | 'overdue'
  q?: string
  includeInactive?: boolean
  page?: number
  limit?: number
}
export interface DebtorsResult {
  items: DebtorItem[]
  meta: { page: number; limit: number; total: number; totalPages: number }
  totals: DebtorsTotals
  /** Sinf filtri uchun joriy o'quv yili sinflari */
  classes?: { id: string; name: string }[]
}

export interface OverviewMonth {
  period: string
  charged: number
  collected: number
}
export interface OverviewRecent {
  id: string
  createdAt: string
  type: LedgerType
  method: LedgerMethod | null
  receiptNo: string | null
  /** Jurnal belgisi: payment manfiy, storno/qaytarish musbat */
  amount: number
  studentId: string
  studentName: string
  className: string | null
  createdByName: string | null
  reversed: boolean
  note: string | null
}
export interface FinanceOverview {
  academicYearId: string
  months: OverviewMonth[]
  current: OverviewMonth
  totals: {
    debt: number
    debtorsCount: number
    overdue: number
    advance: number
    advanceCount: number
    activeContracts: number
    yearCharged: number
    yearCollected: number
    collectionRate: number | null
  }
  methods: { method: LedgerMethod; amount: number }[]
  recent: OverviewRecent[]
}

// ---- F3.5: ommaviy amallar ----
export interface BulkCreateInput {
  academicYearId: string
  feePlanId: string
  classIds: string[]
  startDate?: string
}
export type BulkSkipReason = 'active' | 'draft' | 'overlap'
export interface BulkCreatePreview {
  academicYearId: string
  feePlanId: string
  classIds: string[]
  counts: { students: number; skipped: number; toCreate: number }
  skipped: { studentId: string; fullName: string; className: string; reason: BulkSkipReason }[]
  toCreate: {
    studentId: string
    fullName: string
    className: string
    payer: { linkId: string; fullName: string | null; relation?: string } | null
  }[]
  plan: { id: string; name: string; monthlyAmount: number }
  startDate: string
  startPeriod: string
  firstMonthFactor: { num: number; den: number; billable: boolean; note: string | null }
  pastMonths: number
  catchUpTotal: number
  currentMonthTotal: number
  requiresApprove: boolean
  previewHash: string
}
export interface BulkOperationBase {
  operationId: string
  kind: string
  idempotent: boolean
  createdAt: string
}
export interface BulkCreateResult extends BulkOperationBase {
  result: {
    counts: { students: number; skipped: number; created: number }
    contractIds: string[]
    numbers: { first: string; last: string }
    plan: { id: string; name: string; monthlyAmount?: number }
    startDate: string
    startPeriod: string
    chargeStatus: 'pending' | 'done' | 'partial'
    charged: { contracts: number; months: number }
    chargeErrors: { contractId: string; message: string }[]
  }
}
export interface BulkAmendInput {
  feePlanId: string
  effectiveFrom: string
  monthlyAmount: number
  reason: string
  classIds?: string[]
  includeCustom: boolean
  updatePlan: boolean
}
export interface BulkAmendTarget {
  contractId: string
  number: string
  status: ContractStatus
  studentId: string
  studentName: string
  className: string
  currentAmount: number
  /** Shu shartnoma uchun amal qilish oyi: kech boshlanganda uning boshlanish oyi */
  effectiveFrom: string
  newAmount: number
  recalcDelta: number
  recalcMonths: number
}
export interface BulkAmendPreview {
  effectiveFrom: string
  counts: {
    candidates: number
    targets: number
    skipped: number
    same: number
    custom: number
    outOfTerm: number
  }
  targets: BulkAmendTarget[]
  skipped: (Partial<BulkAmendTarget> & {
    contractId: string
    studentName: string
    className: string
    reason: 'same' | 'custom'
  })[]
  recalc: { contracts: number; months: number; total: number; absTotal: number }
  threshold: number
  requiresApprove: boolean
  requiresSuperadmin: boolean
  yearlyDelta: number
  previewHash: string
}
export interface BulkAmendResult extends BulkOperationBase {
  result: {
    counts: BulkAmendPreview['counts'] & { amendments: number; adjustments: number }
    contractIds: string[]
    recalc: BulkAmendPreview['recalc']
    newAmount?: number
    effectiveFrom?: string
    planUpdated: boolean
    plan?: { id: string; name: string }
  }
}

/** GET /finance/classes (finance.view|manage): sinf tanlovi uchun, classes.view shart emas */
export interface FinanceClass {
  id: string
  name: string
  grade: number
  academicYearId: string
}

// ---- Boshlang'ich qoldiq (F3.6) ----
export type OpeningKind = 'debt' | 'advance'
export interface OpeningCreateBody {
  kind: OpeningKind
  amount: number
  note?: string
  idempotencyKey: string
}
/** Yozuv (summa ishorali: qarz +, avans -) + yangi qoldiq */
export interface OpeningCreateResult extends LedgerEntry {
  balance: number
  idempotent: boolean
}
export type OpeningRowStatus = 'ok' | 'exists' | 'error'
export interface OpeningImportRow {
  row: number
  status: OpeningRowStatus
  data: {
    studentCode: string | null
    studentName: string | null
    className: string | null
    kind: OpeningKind | null
    amount: number | null
    note: string | null
  }
  student: { fullName: string; className: string | null } | null
  signedAmount: number | null
  existingEntryId: string | null
  needsSuperadmin: boolean
  errors: string[]
}
export interface OpeningImportPreview {
  importId: string
  expiresAt: string
  fileName: string
  fileHash: string
  /** Shu fayl avval import qilingan bo'lsa o'sha sana (ISO) */
  previouslyImported: string | null
  previewHash: string
  threshold: number
  needsSuperadmin: boolean
  summary: {
    total: number
    ok: number
    exists: number
    error: number
    debtTotal: number
    advanceTotal: number
    needsSuperadmin: number
  }
  rows: OpeningImportRow[]
}
export interface OpeningImportResult {
  operationId: string
  idempotent: boolean
  result: {
    counts: { total: number; created: number; exists: number; error: number }
    debtTotal: number
    advanceTotal: number
  }
}

/** F3b: superadmin uchun barcha maktablar (faqat o'qish) */
export interface NetworkOpenCashDays {
  count: number
  items: { date: string; cashierName: string | null }[]
}
export interface NetworkSchoolRow {
  schoolId: string
  name: string
  enabled: boolean
  studentsCount: number
  activeContracts: number
  charged: number
  discount: number
  adjustment: number
  accrualNet: number
  collected: number
  byMethod: Record<LedgerMethod, number>
  refunds: number
  netCollected: number
  /** Naqd ulushi, %; tushum 0 bo'lsa null */
  cashShare: number | null
  /** Yig'ilish darajasi, %; hisoblangan 0 bo'lsa null */
  collectionRate: number | null
  debt: number
  debtorsCount: number
  overdue: number
  advance: number
  advanceCount: number
  openCashDays: NetworkOpenCashDays
}
export interface NetworkMonth {
  period: string
  charged: number
  collected: number
  bySchool: { schoolId: string; charged: number; collected: number }[]
}
export type NetworkAlert = { schoolId: string; schoolName: string; at: string } & (
  | { type: 'reconcile_fix'; studentId: string | null; before: number | null; after: number | null }
  | { type: 'big_reversal'; amount: number; receiptNo: string | null; createdByName: string | null }
  | { type: 'cash_diff'; date: string; diff: number; cashierName: string | null }
  | { type: 'open_cash_day'; date: string; cashierName: string | null }
)
export type NetworkAlertType = NetworkAlert['type']
export interface NetworkReport {
  period: string
  from: string
  to: string
  schools: NetworkSchoolRow[]
  months: NetworkMonth[]
  totals: Omit<NetworkSchoolRow, 'schoolId' | 'name' | 'enabled' | 'openCashDays'> & {
    openCashDays: number
  }
  alerts: NetworkAlert[]
  generatedAt: string
  tookMs: number
}
export interface NetworkParams {
  period: string
  from?: string
  to?: string
}

export const financeApi = {
  classes: (academicYearId?: string) =>
    getData<FinanceClass[]>('/finance/classes', { academicYearId }),
  /** Kassa qidiruvi: ism/sinf, ko'pi bilan 10 */
  search: (q: string, limit = 10) =>
    getData<FinanceStudentHit[]>('/finance/students/search', { q, limit }),
  balance: (studentId: string) => getData<FinanceBalance>(`/finance/students/${studentId}/balance`),
  months: (studentId: string, academicYearId?: string) =>
    getData<StudentMonths>(`/finance/students/${studentId}/months`, { academicYearId }),
  ledger: (studentId: string, params: { page?: number; limit?: number } = {}) =>
    getPage<LedgerRow>(`/finance/students/${studentId}/ledger`, params),
  contracts: (params: { studentId?: string; status?: ContractStatus; academicYearId?: string }) =>
    getPage<FinanceContract>('/finance/contracts', { limit: 100, ...params }),
  contractList: (params: ContractListParams = {}) =>
    getPage<ContractListItem>('/finance/contracts', params),
  contract: (id: string) => getData<ContractDetail>(`/finance/contracts/${id}`),
  createContract: (body: ContractCreateBody) =>
    sendData<ContractCreateResult>('post', '/finance/contracts', body),
  activateContract: (id: string) =>
    sendData<ContractActivateResult>('post', `/finance/contracts/${id}/activate`),
  cancelContract: (id: string, reason: string) =>
    sendData<ContractListItem>('post', `/finance/contracts/${id}/cancel`, { reason }),
  terminateContract: (id: string, body: { endDate?: string; reason: string }) =>
    sendData<ContractListItem & NeedsRecalc>('post', `/finance/contracts/${id}/terminate`, body),
  createAmendment: (
    id: string,
    body: { effectiveFrom: string; monthlyAmount: number; reason: string },
  ) =>
    sendData<ContractAmendment & NeedsRecalc>('post', `/finance/contracts/${id}/amendments`, body),
  recalcPreview: (id: string) => getData<RecalcPreview>(`/finance/contracts/${id}/recalc`),
  recalcConfirm: (id: string, body: { idempotencyKey: string; expectedTotal: number }) =>
    sendData<RecalcResult>('post', `/finance/contracts/${id}/recalc/confirm`, body),
  bulkContractsPreview: (body: BulkCreateInput) =>
    sendData<BulkCreatePreview>('post', '/finance/contracts/bulk/preview', body),
  bulkContractsConfirm: (body: BulkCreateInput & { previewHash: string; idempotencyKey: string }) =>
    sendData<BulkCreateResult>('post', '/finance/contracts/bulk/confirm', body),
  bulkAmendPreview: (body: BulkAmendInput) =>
    sendData<BulkAmendPreview>('post', '/finance/contracts/bulk-amend/preview', body),
  bulkAmendConfirm: (body: BulkAmendInput & { previewHash: string; idempotencyKey: string }) =>
    sendData<BulkAmendResult>('post', '/finance/contracts/bulk-amend/confirm', body),
  createOpening: (studentId: string, body: OpeningCreateBody) =>
    sendData<OpeningCreateResult>('post', `/finance/students/${studentId}/opening-balance`, body),
  reverseOpening: (entryId: string, reason: string) =>
    sendData<LedgerEntry>('post', `/finance/opening-balances/${entryId}/reverse`, { reason }),
  openingTemplate: () =>
    downloadFile('/finance/opening-balances/template', {
      fallbackName: 'boshlangich-qoldiq-shablon.xlsx',
    }),
  async openingImportPreview(file: File): Promise<OpeningImportPreview> {
    const form = new FormData()
    form.append('file', file)
    const res = await http.post<ApiSuccess<OpeningImportPreview>>(
      '/finance/opening-balances/import/preview',
      form,
      { timeout: 120000 },
    )
    return res.data.data
  },
  openingImportConfirm: (body: { importId: string; previewHash: string; idempotencyKey: string }) =>
    sendData<OpeningImportResult>('post', '/finance/opening-balances/import/confirm', body),
  openingImportErrors: (importId: string) =>
    downloadFile(`/finance/opening-balances/import/${importId}/errors`, {
      fallbackName: 'boshlangich-qoldiq-xatolar.xlsx',
    }),
  createDiscount: (body: DiscountCreateBody) =>
    sendData<FinanceDiscount & NeedsRecalc>('post', '/finance/discounts', body),
  revokeDiscount: (id: string, reason: string) =>
    sendData<FinanceDiscount & NeedsRecalc>('post', `/finance/discounts/${id}/revoke`, { reason }),
  feePlans: (
    params: { academicYearId?: string; isActive?: boolean; page?: number; limit?: number } = {},
  ) => getPage<FeePlan>('/finance/fee-plans', { limit: 100, ...params }),
  createFeePlan: (body: FeePlanBody) => sendData<FeePlan>('post', '/finance/fee-plans', body),
  updateFeePlan: (id: string, body: FeePlanBody) =>
    sendData<FeePlan>('patch', `/finance/fee-plans/${id}`, body),
  discounts: (params: { studentId?: string; contractId?: string }) =>
    getPage<FinanceDiscount>('/finance/discounts', { limit: 100, ...params }),
  createPayment: (body: PaymentBody) => sendData<CashResult>('post', '/finance/payments', body),
  reverseEntry: (entryId: string, reason: string) =>
    sendData<LedgerEntry>('post', `/finance/entries/${entryId}/reverse`, { reason }),
  createRefund: (body: RefundBody) => sendData<CashResult>('post', '/finance/refunds', body),
  /** Shartnoma PDF (blob, finance.view) */
  async contractPdf(contractId: string): Promise<Blob> {
    const res = await http.get<Blob>(`/finance/contracts/${contractId}/pdf`, {
      responseType: 'blob',
    })
    return res.data
  },
  /** To'lovchi hujjati (finance.manage); javobda faqat maska */
  setPayerDoc: (contractId: string, body: PayerDocBody) =>
    sendData<PayerDocMasked>('patch', `/finance/contracts/${contractId}/payer-doc`, body),
  /** Kvitansiya PDF (blob) */
  async receiptPdf(entryId: string): Promise<Blob> {
    const res = await http.get<Blob>(`/finance/receipts/${entryId}.pdf`, { responseType: 'blob' })
    return res.data
  },
  cashDays: (params: { date?: string; cashierId?: string; page?: number; limit?: number } = {}) =>
    getPage<CashDay>('/finance/cash-days', params) as Promise<Paginated<CashDay>>,
  closeCashDay: (body: CashDayCloseBody) =>
    sendData<CashDay>('post', '/finance/cash-days/close', body),
  debtors: (params: DebtorsParams = {}) => getData<DebtorsResult>('/finance/debtors', params),
  overview: (academicYearId?: string) =>
    getData<FinanceOverview>('/finance/overview', { academicYearId }),
  dailyReport: (params: { date?: string; cashierId?: string } = {}) =>
    getData<DailyReport>('/finance/reports/daily', params),
  monthlyReport: (params: { from?: string; to?: string } = {}) =>
    getData<MonthlyReport>('/finance/reports/monthly', params),
  classesReport: (academicYearId?: string) =>
    getData<ClassesReport>('/finance/reports/classes', { academicYearId }),
  discountsReport: (params: DiscountsReportParams = {}) =>
    getData<DiscountsReport>('/finance/reports/discounts', params),
  /** Faqat superadmin; X-School-Id kerak emas. Javob 1-4 s olishi mumkin */
  network: (params: NetworkParams) => getData<NetworkReport>('/finance/network', params),
}
