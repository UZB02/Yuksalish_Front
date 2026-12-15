import type { RouteLocationNormalized, RouteLocationRaw, RouteMeta, Router } from 'vue-router'
import type { Role } from '@/api/types'
import { NAV_ITEMS } from '@/constants/navigation'
import { useAuthStore } from '@/stores/auth'
import { useBrandingStore } from '@/stores/branding'
import { useFeaturesStore, type FeatureKey } from '@/stores/features'
import { useFinanceSettingsStore } from '@/stores/financeSettings'
import { useLeadsSettingsStore } from '@/stores/leadsSettings'
import { i18n } from '@/i18n'

declare module 'vue-router' {
  interface RouteMeta {
    /** Autentifikatsiya talab qilinadi (standart: true) */
    public?: boolean
    /** Faqat mehmonlar uchun (login) */
    guestOnly?: boolean
    roles?: Role[]
    permission?: string
    /** Ruxsatlardan kamida bittasi yetarli */
    anyPermission?: string[]
    titleKey?: string
    /**
     * Forma sahifalari uchun o'qishga qulay kenglik (max-w-7xl). Belgilanmasa sahifa
     * ekran kengligini egallaydi (jadval/ro'yxatlar sidebar yig'ilganda kengayadi).
     */
    narrow?: boolean
    /** Modul maktab uchun yoqilgan bo'lishi shart (masalan, 'exams'); aks holda ruxsat yo'q */
    feature?: FeatureKey
    /** Faqat o'qituvchi roli uchun qo'shimcha shart (masalan, 'teacherQuizzes': o'z testlarini yaratish yoqilgan) */
    teacherFeature?: FeatureKey
    /** Moliya moduli maktab uchun yoqilgan bo'lishi shart (superadmin: o'chiq bo'lsa ham kiradi, sahifa izoh beradi) */
    financeModule?: boolean
    /** Lidlar moduli maktab uchun yoqilgan bo'lishi shart (leads.enabled); o'chiq bo'lsa ruxsat yo'q */
    leadsModule?: boolean
    /** Faqat menyu: "barcha maktablar" bandi superadmin maktab tanlamagan holatda ko'rinadi */
    leadsNetwork?: boolean
  }
}

/** Guard ishlatadigan minimal auth interfeysi (testlash oson bo'lishi uchun). */
export interface AccessContext {
  isAuthenticated: boolean
  /** Ilova ochilganda tarmoq yo'q edi: sessiya holati noma'lum, login'ga emas, offline ekraniga yo'naltiramiz. */
  networkError?: boolean
  hasRole: (roles?: Role[]) => boolean
  hasPermission: (permission?: string) => boolean
  /** Modul (feature flag) joriy maktab uchun yoqilganmi. Berilmasa, feature talab qilgan sahifalar yopiq. */
  isFeatureEnabled?: (feature: FeatureKey) => boolean
  /** Moliya moduli (finance.enabled) joriy maktab uchun yoqilganmi */
  isFinanceEnabled?: () => boolean
  /** Lidlar moduli (leads.enabled) joriy maktab uchun yoqilganmi */
  isLeadsEnabled?: () => boolean
  /** Superadmin va maktab tanlanmagan (lidlar tarmoq ko'rinishi uchun) */
  isLeadsNetwork?: () => boolean
}

export function canAccess(
  ctx: Pick<
    AccessContext,
    | 'hasRole'
    | 'hasPermission'
    | 'isFeatureEnabled'
    | 'isFinanceEnabled'
    | 'isLeadsEnabled'
    | 'isLeadsNetwork'
  >,
  meta: Pick<
    RouteMeta,
    | 'roles'
    | 'permission'
    | 'anyPermission'
    | 'feature'
    | 'teacherFeature'
    | 'financeModule'
    | 'leadsModule'
    | 'leadsNetwork'
  >,
): boolean {
  if (!ctx.hasRole(meta.roles) || !ctx.hasPermission(meta.permission)) return false
  if (meta.feature && !ctx.isFeatureEnabled?.(meta.feature)) return false
  // Moliya: o'chiq maktabda yopiq; superadmin o'qiy oladi (sahifa moliya o'chiqligini izohlaydi)
  if (meta.financeModule && !ctx.hasRole(['superadmin']) && !ctx.isFinanceEnabled?.()) return false
  // Lidlar: o'chiq maktabda hamma uchun yopiq (backend ham 403 qaytaradi)
  if (meta.leadsModule && !ctx.isLeadsEnabled?.()) return false
  if (meta.leadsNetwork && !ctx.isLeadsNetwork?.()) return false
  // O'qituvchi roli uchun qo'shimcha modul sharti (superadmin/ma'muriyatga ta'sir qilmaydi)
  if (
    meta.teacherFeature &&
    ctx.hasRole(['teacher']) &&
    !ctx.isFeatureEnabled?.(meta.teacherFeature)
  ) {
    return false
  }
  if (meta.anyPermission && meta.anyPermission.length > 0) {
    return meta.anyPermission.some((p) => ctx.hasPermission(p))
  }
  return true
}

/** Foydalanuvchi uchun birinchi ruxsat etilgan menyu bandi (bosh sahifa). */
export function firstAllowedRouteName(ctx: AccessContext): string | null {
  const item = NAV_ITEMS.find((i) => canAccess(ctx, i))
  return item?.name ?? null
}

/** `/finance` kirish sahifasi: view -> Umumiy; cash/approve -> Kassa; faqat reports -> Hisobotlar */
export function financeLanding(
  hasPermission: (p?: string) => boolean,
): 'finance-overview' | 'finance-cash' | 'finance-reports' {
  if (hasPermission('finance.view')) return 'finance-overview'
  if (hasPermission('finance.cash') || hasPermission('finance.approve')) return 'finance-cash'
  if (hasPermission('finance.reports')) return 'finance-reports'
  return 'finance-cash'
}

/** PWA shortcut (`/?go=...`) uchun nomzod marshrutlar: birinchi ruxsat etilgani tanlanadi. */
export const SHORTCUT_TARGETS: Record<string, string[]> = {
  scoring: ['scoring', 'my-classes'],
  grading: ['grading'],
  attendance: ['attendance'],
}

function shortcutTarget(go: unknown, ctx: AccessContext): string | null {
  const key = Array.isArray(go) ? go[0] : go
  const candidates = typeof key === 'string' ? SHORTCUT_TARGETS[key] : undefined
  if (!candidates) return null
  for (const name of candidates) {
    const item = NAV_ITEMS.find((i) => i.name === name)
    if (item && canAccess(ctx, item)) return name
  }
  return null
}

/**
 * Marshrutga o'tishga ruxsatni hal qiladi.
 * true - ruxsat; aks holda yo'naltirish manzili.
 */
export function resolveAccess(
  to: Pick<RouteLocationNormalized, 'name' | 'fullPath' | 'meta'> &
    Partial<Pick<RouteLocationNormalized, 'query'>>,
  ctx: AccessContext,
): true | RouteLocationRaw {
  const meta = to.meta

  if (meta.public) {
    if (meta.guestOnly && ctx.isAuthenticated) return { name: 'home' }
    return true
  }

  if (!ctx.isAuthenticated) {
    if (ctx.networkError) {
      return { name: 'offline', query: { redirect: to.fullPath || '/' } }
    }
    const redirect = to.fullPath && to.fullPath !== '/' ? to.fullPath : undefined
    return { name: 'login', query: redirect ? { redirect } : undefined }
  }

  if (to.name === 'home') {
    const shortcut = shortcutTarget(to.query?.go, ctx)
    if (shortcut) return { name: shortcut }
    const target = firstAllowedRouteName(ctx)
    // Birinchi band moliya bo'lsa, /finance kirish qoidasi (faqat reports -> Hisobotlar)
    if (target === 'finance-cash') return { name: financeLanding(ctx.hasPermission) }
    return target ? { name: target } : { name: 'forbidden' }
  }

  if (!canAccess(ctx, meta)) {
    return { name: 'forbidden' }
  }
  return true
}

/** Guard va menyu uchun kontekst: auth + modul (feature) holati */
export function accessContext(): AccessContext {
  const auth = useAuthStore()
  const features = useFeaturesStore()
  const finance = useFinanceSettingsStore()
  const leads = useLeadsSettingsStore()
  return {
    isAuthenticated: auth.isAuthenticated,
    networkError: auth.networkError,
    hasRole: auth.hasRole,
    hasPermission: auth.hasPermission,
    isFeatureEnabled: features.isEnabled,
    isFinanceEnabled: () => finance.enabled,
    isLeadsEnabled: () => leads.enabled,
  }
}

export function installGuards(router: Router) {
  router.beforeEach(async (to) => {
    const auth = useAuthStore()
    // Sessiyani (httpOnly refresh cookie orqali) bir marta tiklaymiz.
    if (!auth.initialized) await auth.init()
    // Modul darvozasi: sahifa feature talab qilsa, joriy maktab sozlamasi avval yuklanadi
    if (auth.isAuthenticated && to.meta.feature) await useFeaturesStore().load()
    // Bosh sahifa yo'naltirishi moliya bandlarini ham ko'radi: sozlama yuklanmasa faqat-moliya admini
    // "forbidden" ga tushardi. Moliya ruxsati yo'q foydalanuvchi uchun load() so'rovsiz qaytadi.
    if (auth.isAuthenticated && (to.meta.financeModule || to.name === 'home')) {
      await useFinanceSettingsStore().load()
    }
    // Lidlar bandi: maktab sozlamasi (leads.enabled) yuklanmaguncha qaror chiqarilmaydi
    if (auth.isAuthenticated && (to.meta.leadsModule || to.name === 'home')) {
      await useLeadsSettingsStore().load()
    }
    return resolveAccess(to, accessContext())
  })

  router.afterEach((to) => {
    const t = i18n.global.t
    const title = to.meta.titleKey ? t(to.meta.titleKey) : ''
    useBrandingStore().setPageTitle(title)
  })
}
