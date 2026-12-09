import type { FinanceSettings, MidMonthMode } from '@/api/types'

/** Serverdagi (Yuksalish_backend: finance.settings.ts) kalitlar va standart qiymatlar bilan bir xil */
export const FINANCE_KEYS = [
  'enabled',
  'billableMonths',
  'dueDay',
  'rounding',
  'midMonthRule',
  'twoPersonThreshold',
  'cashDayClosing',
  'fiscal',
  'reminders',
  'contractFields',
  'contract',
] as const
export type FinanceKey = (typeof FINANCE_KEYS)[number]
export type FinanceFormErrors = Partial<Record<FinanceKey, string>>

/** O'quv yili tartibi: sentyabrdan avgustgacha */
export const MONTH_ORDER = [9, 10, 11, 12, 1, 2, 3, 4, 5, 6, 7, 8] as const
export const ROUNDING_STEPS = [1, 100, 500, 1000] as const
export const ROUNDING_MODES = ['floor', 'round', 'ceil'] as const
export const MID_MONTH_MODES: MidMonthMode[] = ['full', 'half', 'prorata', 'none']
export const FISCAL_MODES = ['off', 'local'] as const
export const MAX_SOM = 1_000_000_000_000

export const DEFAULT_FINANCE_FORM: FinanceSettings = {
  enabled: false,
  billableMonths: [9, 10, 11, 12, 1, 2, 3, 4, 5],
  dueDay: 10,
  rounding: { step: 100, mode: 'floor' },
  midMonthRule: { arriveCutoffDay: 15, arriveMode: 'half', leaveCutoffDay: 15, leaveMode: 'half' },
  twoPersonThreshold: 1_000_000,
  cashDayClosing: true,
  fiscal: { mode: 'off', ikpu: '', packageCode: '', vatPercent: 0, tin: '' },
  reminders: {
    enabled: true,
    beforeDays: 3,
    afterDue: true,
    paymentNotify: true,
    sendTime: '10:00',
  },
  contractFields: { pinfl: false, passport: false },
  contract: { termsText: '', bankName: '', account: '', mfo: '', directorName: '', tin: '' },
}

/** Backend zod chegaralari (finance.settings.ts) */
export const CONTRACT_LIMITS = {
  termsText: 8000,
  bankName: 200,
  account: 50,
  mfo: 20,
  directorName: 200,
  tin: 20,
} as const
export const SEND_TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/

type T = (key: string, p?: Record<string, unknown>) => string
const isInt = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n)
const inRange = (n: unknown, a: number, b: number) => isInt(n) && n >= a && n <= b

/** Oylarni o'quv yili tartibida (sentyabrdan) saralaydi */
export const sortMonths = (m: readonly number[]) =>
  [...m].sort((a, b) => MONTH_ORDER.indexOf(a as never) - MONTH_ORDER.indexOf(b as never))

/** Yoqish uchun majburiy shartlar (oylar bo'sh emas, muddat kuni 1..28); xato bo'lsa matn */
export function enableBlocker(v: FinanceSettings, t: T): string {
  const m = v.billableMonths
  if (!Array.isArray(m) || m.length === 0) return t('settingsFinance.errors.monthsEmpty')
  if (!inRange(v.dueDay, 1, 28)) return t('settingsFinance.errors.dueDay')
  return ''
}

export function validateFinanceSettings(v: FinanceSettings, t: T): FinanceFormErrors {
  const e: FinanceFormErrors = {}
  const m = v.billableMonths
  if (!Array.isArray(m) || m.length === 0)
    e.billableMonths = t('settingsFinance.errors.monthsEmpty')
  else if (m.some((x) => !inRange(x, 1, 12)) || new Set(m).size !== m.length)
    e.billableMonths = t('settingsFinance.errors.monthsInvalid')
  if (!inRange(v.dueDay, 1, 28)) e.dueDay = t('settingsFinance.errors.dueDay')
  const r = v.midMonthRule
  if (r && (!inRange(r.arriveCutoffDay, 1, 31) || !inRange(r.leaveCutoffDay, 1, 31)))
    e.midMonthRule = t('settingsFinance.errors.cutoff')
  const th = v.twoPersonThreshold
  if (!isInt(th) || th < 0 || th > MAX_SOM)
    e.twoPersonThreshold = t('settingsFinance.errors.threshold')
  const f = v.fiscal
  if (f) {
    if (!inRange(f.vatPercent, 0, 100)) e.fiscal = t('settingsFinance.errors.vat')
    else if ((f.ikpu ?? '').trim().length > 50 || (f.packageCode ?? '').trim().length > 50)
      e.fiscal = t('settingsFinance.errors.codeLen')
    else if ((f.tin ?? '').trim().length > 20) e.fiscal = t('settingsFinance.errors.tinLen')
  }
  const rm = v.reminders
  if (rm) {
    if (!inRange(rm.beforeDays, 1, 10)) e.reminders = t('settingsFinance.errors.beforeDays')
    else if (!SEND_TIME_RE.test(rm.sendTime ?? ''))
      e.reminders = t('settingsFinance.errors.sendTime')
  }
  const c = v.contract
  if (c) {
    const over = (Object.keys(CONTRACT_LIMITS) as (keyof typeof CONTRACT_LIMITS)[]).find(
      (k) => k !== 'termsText' && (c[k] ?? '').trim().length > CONTRACT_LIMITS[k],
    )
    if ((c.termsText ?? '').length > CONTRACT_LIMITS.termsText)
      e.contract = t('settingsFinance.errors.termsLen')
    else if (over)
      e.contract = t('settingsFinance.errors.contractLen', { n: CONTRACT_LIMITS[over] })
  }
  return e
}

const MONTH_KEYS = [
  '',
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
]
export const monthLabel = (t: T, n: number) => t(`settingsFinance.months.${MONTH_KEYS[n] ?? n}`)

/** Hisoblash qoidalari o'zgarsa (moliya yoqiq): o'tgan oylarga ta'sir qilmasligi haqida ogohlantirish */
export function financeWarnings(before: FinanceSettings, after: FinanceSettings, t: T): string[] {
  if (!after.enabled || !before.enabled) return []
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  const changed =
    !same(before.billableMonths, after.billableMonths) ||
    !same(before.rounding, after.rounding) ||
    !same(before.midMonthRule, after.midMonthRule) ||
    before.dueDay !== after.dueDay
  return changed ? [t('settingsFinance.warnFuture')] : []
}

/** Foydalanuvchiga ko'rsatiladigan qiymat (xulosa va "umumiy qiymat" yozuvi) */
export function formatFinanceValue(t: T, key: string, value: unknown): string | null {
  if (key === 'billableMonths' && Array.isArray(value))
    return sortMonths(value as number[])
      .map((n) => monthLabel(t, n))
      .join(', ')
  if (key === 'dueDay' && typeof value === 'number') return t('settingsFinance.dayN', { n: value })
  if (key === 'rounding' && value && typeof value === 'object') {
    const r = value as FinanceSettings['rounding']
    return t('settingsFinance.roundingSummary', {
      step: r.step,
      mode: t(`settingsFinance.options.roundingMode.${r.mode}`),
    })
  }
  if (key === 'midMonthRule' && value && typeof value === 'object') {
    const r = value as FinanceSettings['midMonthRule']
    return t('settingsFinance.midSummary', {
      aDay: r.arriveCutoffDay,
      aMode: t(`settingsFinance.options.midMode.${r.arriveMode}`),
      lDay: r.leaveCutoffDay,
      lMode: t(`settingsFinance.options.midMode.${r.leaveMode}`),
    })
  }
  if (key === 'twoPersonThreshold' && typeof value === 'number')
    return `${new Intl.NumberFormat('ru-RU').format(value)} ${t('finance.money.unit')}`
  if (key === 'fiscal' && value && typeof value === 'object') {
    const f = value as FinanceSettings['fiscal']
    return f.mode === 'off'
      ? t('settingsFinance.options.fiscalMode.off')
      : t('settingsFinance.fiscalSummary', { vat: f.vatPercent })
  }
  if (key === 'reminders' && value && typeof value === 'object') {
    const r = value as FinanceSettings['reminders']
    return r.enabled
      ? t('settingsFinance.remindersSummary', { n: r.beforeDays, time: r.sendTime })
      : t('settings.no')
  }
  if (key === 'contractFields' && value && typeof value === 'object') {
    const f = value as FinanceSettings['contractFields']
    const on = [f.pinfl && 'PINFL', f.passport && t('settingsFinance.passport')].filter(Boolean)
    return on.length ? on.join(', ') : t('settings.no')
  }
  if (key === 'contract' && value && typeof value === 'object') {
    const c = value as FinanceSettings['contract']
    return c.termsText || c.bankName || c.account
      ? t('settingsFinance.contractFilled')
      : t('settings.notSet')
  }
  return null
}
