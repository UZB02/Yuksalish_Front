import type { DebtorItem } from '@/api/finance.api'
import { monthFull } from '@/utils/financeFormat'

export type DebtorStatus =
  | { kind: 'inactive' }
  | { kind: 'overdue'; month: string }
  | { kind: 'current'; month: string; dueDay: number | null }

/**
 * Qarzdor holati belgisi: chiqib ketgan > kechikkan (muddati o'tgan qarz bor) > joriy oy.
 * `today` — bugungi sana YYYY-MM-DD (Asia/Tashkent).
 */
export function debtorStatus(d: DebtorItem, today: string): DebtorStatus {
  if (d.studentStatus !== 'active') return { kind: 'inactive' }
  if (d.overdue > 0) {
    return { kind: 'overdue', month: d.oldestOverduePeriod ? monthFull(d.oldestOverduePeriod) : '' }
  }
  const dueDay = Number.isInteger(d.dueDay) && d.dueDay! >= 1 && d.dueDay! <= 31 ? d.dueDay! : null
  return { kind: 'current', month: monthFull(today), dueDay }
}

/** Foiz: 0..1 yoki 0..100 emas, backend butun/kasr foiz beradi; null -> "—" */
export function formatRate(rate: number | null | undefined): string {
  if (rate === null || rate === undefined || !Number.isFinite(rate)) return '—'
  return `${Math.round(rate)}%`
}
