import { isPhoneComplete } from './phone'

/** Taklif kodi: harf/raqam, ekranda `XXXX-XXXX` */
export function formatCode(raw: string): string {
  const c = raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8)
  return c.length > 4 ? `${c.slice(0, 4)}-${c.slice(4)}` : c
}
export const isCodeComplete = (v: string) => formatCode(v).replace('-', '').length === 8

/** Parol qoidasi backend bilan bir xil: >= 8, kamida bitta harf va raqam */
export const isPasswordValid = (p: string) =>
  p.length >= 8 && p.length <= 128 && /\p{L}/u.test(p) && /\d/.test(p)

export type FieldErrors<K extends string> = Partial<Record<K, string>>

export function validateLogin(v: {
  phone: string
  password: string
}): FieldErrors<'phone' | 'password'> {
  const e: FieldErrors<'phone' | 'password'> = {}
  if (!isPhoneComplete(v.phone)) e.phone = 'val.phone'
  if (!v.password) e.password = 'val.required'
  return e
}

export function validateActivate(v: {
  phone: string
  code: string
  fullName: string
  relation: string
  password: string
  terms: boolean
}): FieldErrors<'phone' | 'code' | 'fullName' | 'relation' | 'password' | 'terms'> {
  const e: FieldErrors<'phone' | 'code' | 'fullName' | 'relation' | 'password' | 'terms'> = {}
  if (!isPhoneComplete(v.phone)) e.phone = 'val.phone'
  if (!isCodeComplete(v.code)) e.code = 'val.code'
  if (v.fullName.trim().length < 3) e.fullName = 'val.name'
  if (!v.relation) e.relation = 'val.required'
  if (!isPasswordValid(v.password)) e.password = 'val.password'
  if (!v.terms) e.terms = 'val.terms'
  return e
}
