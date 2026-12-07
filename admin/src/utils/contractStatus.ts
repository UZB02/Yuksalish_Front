import type { ContractStatus } from '@/api/finance.api'

export type StatusTone = 'success' | 'neutral' | 'warning' | 'danger'

/** Shartnoma holati belgisi rangi: faol — yashil, qoralama — sariq, tugatilgan/bekor — kulrang */
export function statusTone(s: ContractStatus): StatusTone {
  if (s === 'active') return 'success'
  if (s === 'draft') return 'warning'
  return 'neutral'
}
