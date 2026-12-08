type T = (key: string, n?: Record<string, unknown>) => string

/** 3150000 -> "3 150 000" (bo'linmas bo'shliq) */
export function fmtNum(n: number): string {
  const s = String(Math.round(Math.abs(n)))
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')
}

/** 3150000 -> "3 150 000 so'm" (bo'linmas bo'shliq; "so'm" tilga qarab) */
export function fmtSum(n: number, t: T): string {
  return `${n < 0 ? '−' : ''}${fmtNum(n)}\u00a0${t('finance.sum')}`
}

/** Davr "2026-12" -> oy nomi ("Dekabr") */
export const periodMonth = (period: string, t: T) =>
  t(`monthsNom.${Number(period.slice(5, 7)) - 1}`)

/** Muddatgacha necha kun (o'tgan bo'lsa manfiy) */
export function daysUntil(due: string, today: string): number {
  const d = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10))
  return Math.round((d(due) - d(today)) / 86_400_000)
}
