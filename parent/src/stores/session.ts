import { reactive } from 'vue'
import {
  api,
  getToken,
  refreshSession,
  setSessionLostHandler,
  setToken,
  type ParentSelf,
} from '@/lib/http'
import { resetAnnouncements } from './announcements'
import { resetKids } from './children'

export const session = reactive({ parent: null as ParentSelf | null, ready: false })

let initPromise: Promise<void> | null = null

/** Ilova ochilganda bir marta: refresh cookie orqali sessiyani tiklaydi */
export function initSession(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      session.parent = await refreshSession()
      session.ready = true
    })()
  }
  return initPromise
}

interface AuthResult {
  accessToken: string
  parent: ParentSelf
}

function accept(r: AuthResult) {
  setToken(r.accessToken)
  session.parent = r.parent
  session.ready = true
  initPromise = Promise.resolve()
}

export async function login(phone: string, password: string) {
  accept(
    await api<AuthResult>('/parent-auth/login', {
      method: 'POST',
      body: { phone, password },
      anonymous: true,
    }),
  )
}

const tokenAttempts = new Map<string, Promise<void>>()
/**
 * Telegram `/kirish` havolasi bilan kirish. Token bir martalik: bir xil token ikkinchi marta
 * yuborilmaydi (qayta render/qayta ochilishda ham). Token hech qayerda saqlanmaydi va loglanmaydi.
 */
export function loginWithToken(token: string): Promise<void> {
  const prev = tokenAttempts.get(token)
  if (prev) return prev
  const p = api<AuthResult>('/parent-auth/token-login', {
    method: 'POST',
    body: { token },
    anonymous: true,
  }).then(accept)
  // Ishlatilgan token qayta yuborilmaydi (muvaffaqiyatli ham, xato ham): u baribir bir martalik
  tokenAttempts.set(token, p)
  return p
}

export interface ActivateInput {
  phone: string
  code: string
  password: string
  fullName: string
  relation: string
  termsAccepted: true
}
export async function activate(input: ActivateInput) {
  accept(
    await api<AuthResult>('/parent-auth/activate', {
      method: 'POST',
      body: input,
      anonymous: true,
    }),
  )
}

export function clearSession() {
  setToken(null)
  session.parent = null
  resetKids()
  resetAnnouncements()
}

export async function logout() {
  try {
    await api('/parent-auth/logout', { method: 'POST', anonymous: true })
  } catch {
    /* tarmoq xatosi bo'lsa ham mahalliy chiqamiz */
  }
  clearSession()
}

export const isAuthed = () => !!session.parent && !!getToken()

export function bindSessionLost(redirect: () => void) {
  setSessionLostHandler(() => {
    clearSession()
    redirect()
  })
}
