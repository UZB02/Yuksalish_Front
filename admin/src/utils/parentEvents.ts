export const EVENT_TITLE_MAX = 120
export const EVENT_DESCRIPTION_MAX = 2000
export const EVENT_PLACE_MAX = 200

const parts = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Tashkent',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** ISO vaqt -> Toshkent bo'yicha { date: 'yyyy-mm-dd', time: 'HH:MM' } (brauzer mintaqasidan mustaqil) */
export function tashkentParts(iso: string | Date): { date: string; time: string } {
  const p = parts.formatToParts(new Date(iso))
  const get = (type: string) => p.find((x) => x.type === type)?.value ?? ''
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${get('hour')}:${get('minute')}`,
  }
}

/** Toshkent (UTC+5, yozgi vaqt yo'q) sana va vaqtdan ofsetli ISO */
export const toIso = (date: string, time: string) => `${date}T${time}:00+05:00`

export const currentMonth = (now: Date = new Date()) => tashkentParts(now).date.slice(0, 7)

export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y!, m! - 1 + n, 1)).toISOString().slice(0, 7)
}
