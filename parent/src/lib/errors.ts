import { ApiError } from './http'

/** Xatoni i18n kalitiga aylantiradi. `ctx` — joriy ekran (kirish/faollashtirish uchun alohida matn) */
export function errKey(
  e: unknown,
  ctx: 'login' | 'token' | 'activate' | 'claim' | 'password' | 'data' = 'data',
): string {
  if (!(e instanceof ApiError)) return 'err.network'
  if (e.status === 429) return 'err.rateLimited'
  if (e.status >= 500) return 'err.server'
  if (ctx === 'login') {
    if (e.status === 401) return 'err.credentials'
    if (e.status === 403) return 'err.inactive'
  }
  if (ctx === 'token' && [400, 401, 403, 404].includes(e.status)) return 'err.linkInvalid'
  if (ctx === 'activate' || ctx === 'claim') {
    if (e.status === 409) return 'err.conflict'
    if (e.status === 403) return 'err.inactive'
    if (e.status === 400 || e.status === 404 || e.status === 401) return 'err.invalidCode'
  }
  if (ctx === 'password' && e.status === 400) return 'err.wrongPassword'
  if (e.status === 404) return 'err.notFound'
  return 'err.generic'
}
