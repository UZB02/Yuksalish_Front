import type { LeadsSettings } from '@/api/types'

/** Serverdagi (Yuksalish_backend: leads.settings.ts) kalitlar va chegaralar bilan bir xil */
export const LEADS_KEYS = [
  'enabled',
  'ownerScope',
  'firstContactSlaHours',
  'retentionDays',
  'wonRetentionDays',
  'staleDays',
  'purgeEnabled',
  'lostReasons',
  'documents',
  'interviewCriteria',
  'digestTime',
  'quietFrom',
  'quietTo',
  'notifyTaskSoon',
  'slaAlert',
  'waitlistAlert',
  'messageTemplates',
] as const
/** Maktab admini (leads.manage) `enabled` va `purgeEnabled` ni o'zgartira olmaydi (faqat superadmin) */
export const LEADS_OWN_KEYS = LEADS_KEYS.filter((k) => k !== 'enabled' && k !== 'purgeEnabled')
export type LeadsKey = (typeof LEADS_KEYS)[number]
export type LeadsFormErrors = Partial<Record<LeadsKey, string>>

export const LEADS_LIMITS = {
  retention: { min: 1, max: 3650 },
  wonRetention: { min: 1, max: 3650 },
  stale: { min: 30, max: 3650 },
  sla: { min: 1, max: 720 },
  lostReasons: { max: 30, len: 60 },
  documents: { max: 30, len: 80 },
  criteria: { max: 20, len: 60 },
  templates: { max: 20, title: 60, text: 1000 },
} as const

/** Shablon o'zgaruvchilari (server: LEAD_TEMPLATE_VARS) */
export const LEAD_TEMPLATE_VARS = ['bola', 'ota_ona', 'sana', 'vaqt', 'manzil', 'maktab'] as const

export const DEFAULT_LEADS_FORM: LeadsSettings = {
  enabled: false,
  publicFormEnabled: false,
  lostReasons: [],
  retentionDays: 365,
  purgeEnabled: false,
  wonRetentionDays: 90,
  staleDays: 365,
  firstContactSlaHours: 24,
  ownerScope: 'all',
  documents: [],
  interviewCriteria: [],
  digestTime: '08:30',
  quietFrom: '21:00',
  quietTo: '08:00',
  notifyTaskSoon: true,
  slaAlert: true,
  waitlistAlert: true,
  messageTemplates: [],
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/
const KEY_RE = /^[a-z0-9_]+$/

/**
 * Nomdan `key` yasaydi: kichik lotin harf, raqam va `_` (o'zbek apostroflari tushiriladi),
 * 40 belgigacha. `taken` da bor bo'lsa `_2`, `_3` ... qo'shiladi.
 */
export function slugifyKey(
  title: string,
  taken: readonly string[] = [],
  fallback = 'item',
): string {
  let base = title
    .toLowerCase()
    .replace(/['’ʻʼ`‘]/g, '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 34)
    .replace(/_+$/g, '')
  if (!base) base = fallback
  const used = new Set(taken)
  if (!used.has(base)) return base
  for (let n = 2; ; n++) {
    const next = `${base}_${n}`
    if (!used.has(next)) return next
  }
}

/** Matndagi `{...}` o'zgaruvchilar ro'yxati */
export function templateVarsIn(text: string): string[] {
  return [...text.matchAll(/\{([a-z_]+)\}/g)].map((m) => m[1]!)
}

type T = (key: string, p?: Record<string, unknown>) => string

const dup = (arr: string[]) => new Set(arr.map((s) => s.toLowerCase())).size !== arr.length

export function validateLeadsSettings(v: LeadsSettings, t: T): LeadsFormErrors {
  const e: LeadsFormErrors = {}
  const L = LEADS_LIMITS

  const r = v.retentionDays
  if (!Number.isInteger(r) || r < L.retention.min || r > L.retention.max) {
    e.retentionDays = t('settingsLeads.errors.range', L.retention)
  }
  const w = v.wonRetentionDays
  if (!Number.isInteger(w) || w < L.wonRetention.min || w > L.wonRetention.max) {
    e.wonRetentionDays = t('settingsLeads.errors.range', L.wonRetention)
  }
  const st = v.staleDays
  if (!Number.isInteger(st) || st < L.stale.min || st > L.stale.max) {
    e.staleDays = t('settingsLeads.errors.range', L.stale)
  }
  const s = v.firstContactSlaHours
  if (!Number.isInteger(s) || s < L.sla.min || s > L.sla.max) {
    e.firstContactSlaHours = t('settingsLeads.errors.range', L.sla)
  }
  for (const k of ['digestTime', 'quietFrom', 'quietTo'] as const) {
    if (!HHMM.test(v[k] ?? '')) e[k] = t('settingsLeads.errors.time')
  }

  const reasons = v.lostReasons.map((x) => x.trim())
  if (reasons.length < 1) e.lostReasons = t('settingsLeads.errors.reasonsMin')
  else if (reasons.length > L.lostReasons.max)
    e.lostReasons = t('settingsLeads.errors.max', { n: L.lostReasons.max })
  else if (reasons.some((x) => !x)) e.lostReasons = t('settingsLeads.errors.emptyTitle')
  else if (reasons.some((x) => x.length > L.lostReasons.len))
    e.lostReasons = t('settingsLeads.errors.long', { n: L.lostReasons.len })
  else if (dup(reasons)) e.lostReasons = t('settingsLeads.errors.duplicate')

  const keyed = (
    list: { key: string; title: string }[],
    max: number,
    len: number,
  ): string | undefined => {
    if (list.length > max) return t('settingsLeads.errors.max', { n: max })
    if (list.some((x) => !x.title.trim())) return t('settingsLeads.errors.emptyTitle')
    if (list.some((x) => x.title.trim().length > len))
      return t('settingsLeads.errors.long', { n: len })
    if (list.some((x) => !x.key || x.key.length > 40 || !KEY_RE.test(x.key)))
      return t('settingsLeads.errors.key')
    if (dup(list.map((x) => x.key))) return t('settingsLeads.errors.duplicateKey')
    return undefined
  }
  const d = keyed(v.documents, L.documents.max, L.documents.len)
  if (d) e.documents = d
  const c = keyed(v.interviewCriteria, L.criteria.max, L.criteria.len)
  if (c) e.interviewCriteria = c

  const tpl = keyed(v.messageTemplates, L.templates.max, L.templates.title)
  if (tpl) e.messageTemplates = tpl
  else {
    for (const m of v.messageTemplates) {
      const text = m.text.trim()
      if (!text) {
        e.messageTemplates = t('settingsLeads.errors.emptyText', { name: m.title })
        break
      }
      if (text.length > L.templates.text) {
        e.messageTemplates = t('settingsLeads.errors.textLong', { n: L.templates.text })
        break
      }
      const bad = templateVarsIn(text).find(
        (x) => !(LEAD_TEMPLATE_VARS as readonly string[]).includes(x),
      )
      if (bad) {
        e.messageTemplates = t('settingsLeads.errors.unknownVar', { name: m.title, v: `{${bad}}` })
        break
      }
    }
  }
  return e
}

/** O'zgarishlar xulosasi (tasdiq oynasi) uchun qisqa matn */
export function formatLeadsValue(t: T, key: string, value: unknown): string {
  if (key === 'ownerScope') return t(`settingsLeads.options.ownerScope.${String(value)}`)
  if (Array.isArray(value)) {
    const names = value.map((x) =>
      typeof x === 'string' ? x : ((x as { title?: string }).title ?? ''),
    )
    const text = names.join(', ')
    return text.length > 120 ? `${text.slice(0, 117)}...` : text || t('settings.notSet')
  }
  if (typeof value === 'boolean') return value ? t('settings.yes') : t('settings.no')
  if (value === null || value === undefined || value === '') return t('settings.notSet')
  return String(value)
}
