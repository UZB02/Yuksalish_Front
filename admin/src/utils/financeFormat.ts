const UZ_SHORT_MONTHS = [
  'Yan',
  'Fev',
  'Mar',
  'Apr',
  'May',
  'Iyn',
  'Iyl',
  'Avg',
  'Sen',
  'Okt',
  'Noy',
  'Dek',
]

/** "2026-09" -> "Sen" */
export function monthShort(period: string): string {
  const m = /^\d{4}-(\d{2})$/.exec(period)
  return m ? (UZ_SHORT_MONTHS[Number(m[1]) - 1] ?? period) : period
}

/** ISO vaqt -> "10:42" (Asia/Tashkent) */
export function formatTimeTashkent(value: string | null | undefined): string {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Tashkent',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(d)
}

/** ISO vaqt -> "07.12 10:42" (Asia/Tashkent) */
export function formatDayTimeTashkent(value: string | null | undefined): string {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Tashkent',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('day')}.${get('month')} ${get('hour')}:${get('minute')}`
}

/** Ism-familiyadan bosh harflar bilan qisqa nom: "Aliyeva Nodira" -> "Aliyeva N." */
export function shortName(full: string | null | undefined): string {
  if (!full) return ''
  const [first, second] = full.trim().split(/\s+/)
  return second ? `${first} ${second[0]!.toUpperCase()}.` : (first ?? '')
}

const UZ_FULL_MONTHS = [
  'yanvar',
  'fevral',
  'mart',
  'aprel',
  'may',
  'iyun',
  'iyul',
  'avgust',
  'sentabr',
  'oktabr',
  'noyabr',
  'dekabr',
]

/** "2026-09" -> "sentabr" (kichik harf; "{oy}dan", "{oy}gacha" qo'shimchasiz asos) */
export function monthFull(period: string): string {
  const m = /^\d{4}-(\d{2})/.exec(period)
  return m ? (UZ_FULL_MONTHS[Number(m[1]) - 1] ?? '') : ''
}
