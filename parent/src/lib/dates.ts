/** Sana YYYY-MM-DD qatori sifatida ishlanadi; "bugun" Asia/Tashkent bo'yicha. */
const TZ = 'Asia/Tashkent'

export function todayTashkent(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

/** ISO vaqt ("2026-12-05T20:00:00Z") kelsa — Toshkent bo'yicha kunga aylantiradi. */
export const toYmd = (s: string): string => {
  if (s.length <= 10) return s
  const dt = new Date(s)
  return Number.isNaN(+dt) ? s.slice(0, 10) : todayTashkent(dt)
}

export const parseYmd = (s: string) => {
  const [y, m, d] = toYmd(s).split('-').map(Number)
  return { y, m, d }
}
const toUtc = (s: string) => {
  const { y, m, d } = parseYmd(s)
  return new Date(Date.UTC(y, m - 1, d))
}
export const fmtYmd = (dt: Date) => dt.toISOString().slice(0, 10)

export function addDays(s: string, n: number): string {
  const dt = toUtc(s)
  dt.setUTCDate(dt.getUTCDate() + n)
  return fmtYmd(dt)
}
/** Dushanba = 0 ... Yakshanba = 6 */
export const weekdayIndex = (s: string) => (toUtc(s).getUTCDay() + 6) % 7
export const mondayOf = (s: string) => addDays(s, -weekdayIndex(s))
export const monthOf = (s: string) => s.slice(0, 7)

export function addMonths(ym: string, n: number): string {
  const [y, m] = ym.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1 + n, 1))
  return dt.toISOString().slice(0, 7)
}
export const daysInMonth = (ym: string) => {
  const [y, m] = ym.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}

type T = (key: string) => string
/** "5 dekabr" */
export function dayMonth(s: string, t: T): string {
  const { m, d } = parseYmd(s)
  return `${d} ${t(`months.${m - 1}`)}`
}
/** "Dushanba, 5 dekabr" */
export function weekdayDayMonth(s: string, t: T): string {
  return `${t(`weekdays.${weekdayIndex(s)}`)}, ${dayMonth(s, t)}`
}
/** "Dekabr 2026" */
export function monthYear(ym: string, t: T): string {
  const [y, m] = ym.split('-').map(Number)
  const name = t(`monthsNom.${m - 1}`)
  return `${name} ${y}`
}
