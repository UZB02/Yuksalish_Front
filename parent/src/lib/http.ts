/**
 * HTTP qatlami. Access token FAQAT xotirada. 401 -> bitta refresh urinishi (bir vaqtdagi refreshlar bitta promise),
 * keyin so'rov qayta yuboriladi; bo'lmasa `onSessionLost` (kirish sahifasi).
 */
export const API_BASE: string = import.meta.env?.VITE_API_BASE_URL || '/api/v1'

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: { path?: string; message: string }[],
  ) {
    super(message)
  }
}

export interface ParentSelf {
  id: string
  fullName: string
  phone: string
  locale: string
  activatedAt?: string
  telegramLinked: boolean
}

let accessToken: string | null = null
let refreshing: Promise<ParentSelf | null> | null = null
let onSessionLost: () => void = () => {}

export const getToken = () => accessToken
export const setToken = (t: string | null) => {
  accessToken = t
}
export const setSessionLostHandler = (fn: () => void) => {
  onSessionLost = fn
}

async function parseError(res: Response): Promise<ApiError> {
  let body: { error?: { code?: string; message?: string; details?: never } } = {}
  try {
    body = await res.json()
  } catch {
    /* json emas */
  }
  return new ApiError(
    res.status,
    body.error?.code ?? 'HTTP',
    body.error?.message ?? `HTTP ${res.status}`,
    body.error?.details,
  )
}

/** Refresh: bir vaqtda bitta so'rov. Muvaffaqiyatsiz bo'lsa null (token tozalanadi) */
export function refreshSession(): Promise<ParentSelf | null> {
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const res = await fetch(`${API_BASE}/parent-auth/refresh`, {
          method: 'POST',
          credentials: 'include',
        })
        if (!res.ok) {
          accessToken = null
          return null
        }
        const json = (await res.json()) as { data: { accessToken: string; parent: ParentSelf } }
        accessToken = json.data.accessToken
        return json.data.parent
      } catch {
        accessToken = null
        return null
      } finally {
        refreshing = null
      }
    })()
  }
  return refreshing
}

interface Opts {
  method?: string
  body?: unknown
  /** auth talab qilmaydigan (login/activate/refresh) so'rovlar: 401 da refresh urinilmaydi */
  anonymous?: boolean
  raw?: boolean
}

async function send(path: string, o: Opts): Promise<Response> {
  const headers: Record<string, string> = {}
  if (o.body !== undefined) headers['Content-Type'] = 'application/json'
  if (!o.anonymous && accessToken) headers.Authorization = `Bearer ${accessToken}`
  return fetch(`${API_BASE}${path}`, {
    method: o.method ?? 'GET',
    headers,
    credentials: 'include',
    body: o.body !== undefined ? JSON.stringify(o.body) : undefined,
  })
}

async function request(path: string, o: Opts = {}): Promise<Response> {
  let res = await send(path, o)
  if (res.status === 401 && !o.anonymous) {
    const me = await refreshSession()
    if (!me) {
      onSessionLost()
      throw await parseError(res)
    }
    res = await send(path, o)
    if (res.status === 401) {
      accessToken = null
      onSessionLost()
    }
  }
  if (!res.ok) throw await parseError(res)
  return res
}

export async function api<T>(path: string, o: Opts = {}): Promise<T> {
  const res = await request(path, o)
  const json = (await res.json()) as { data: T }
  return json.data
}

/** Sahifalangan javob: `data` bilan birga yuqori darajadagi `meta` ham kerak */
export async function apiPage<T, M>(path: string, o: Opts = {}): Promise<{ data: T; meta: M }> {
  const res = await request(path, o)
  return (await res.json()) as { data: T; meta: M }
}

export async function apiBlob(path: string): Promise<Blob> {
  return (await request(path)).blob()
}

export const isNotFound = (e: unknown) => e instanceof ApiError && e.status === 404
