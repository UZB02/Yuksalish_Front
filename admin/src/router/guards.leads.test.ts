import { describe, expect, it } from 'vitest'
import type { RouteMeta } from 'vue-router'
import type { Role } from '@/api/types'
import { NAV_ITEMS } from '@/constants/navigation'
import router from './index'
import { canAccess, resolveAccess, type AccessContext } from './guards'

function ctx(role: Role | null, permissions: string[] = [], leadsEnabled = true): AccessContext {
  return {
    isAuthenticated: role !== null,
    hasRole: (roles) => !roles || roles.length === 0 || (role !== null && roles.includes(role)),
    hasPermission: (p) => !p || role === 'superadmin' || permissions.includes(p),
    isLeadsEnabled: () => leadsEnabled,
  }
}
const metaOf = (name: string): RouteMeta =>
  router.getRoutes().find((r) => r.name === name)?.meta as RouteMeta
const go = (name: string, c: AccessContext) =>
  resolveAccess({ name, fullPath: `/${name}`, meta: metaOf(name) }, c)

describe('Lidlar marshrutlari va menyu bandlari', () => {
  it('barcha marshrutlar leads.view va leadsModule talab qiladi', () => {
    for (const n of [
      'leads',
      'lead-profile',
      'lead-tasks',
      'admission-events',
      'admission-event',
    ]) {
      expect(metaOf(n).permission).toBe('leads.view')
      expect(metaOf(n).leadsModule).toBe(true)
    }
  })

  it('leads.view + yoqilgan: ruxsat', () => {
    for (const n of [
      'leads',
      'lead-profile',
      'lead-tasks',
      'admission-events',
      'admission-event',
    ]) {
      expect(go(n, ctx('school_admin', ['leads.view']))).toBe(true)
    }
  })

  it('ruxsat yo`q: forbidden', () => {
    expect(go('leads', ctx('school_admin', ['dashboard.view']))).toEqual({ name: 'forbidden' })
  })

  it('maktabda leads.enabled=false: ruxsat yo`q (superadmin ham)', () => {
    expect(go('leads', ctx('school_admin', ['leads.view'], false))).toEqual({ name: 'forbidden' })
    expect(go('lead-tasks', ctx('superadmin', [], false))).toEqual({ name: 'forbidden' })
    expect(go('admission-events', ctx('school_admin', ['leads.view'], false))).toEqual({
      name: 'forbidden',
    })
    expect(go('admission-event', ctx('superadmin', [], false))).toEqual({ name: 'forbidden' })
  })

  it('o`qituvchi kira olmaydi', () => {
    expect(go('leads', ctx('teacher', ['leads.view']))).toEqual({ name: 'forbidden' })
    expect(go('admission-events', ctx('teacher', ['leads.view']))).toEqual({ name: 'forbidden' })
    expect(go('admission-event', ctx('school_admin', ['dashboard.view']))).toEqual({
      name: 'forbidden',
    })
  })

  it('menyu bandlari "Qabul" guruhida, canAccess bilan bir xil shart', () => {
    for (const n of ['leads', 'lead-tasks', 'admission-events']) {
      const it = NAV_ITEMS.find((i) => i.name === n)!
      expect(it.group).toBe('admission')
      expect(canAccess(ctx('school_admin', ['leads.view']), it)).toBe(true)
      expect(canAccess(ctx('school_admin', ['leads.view'], false), it)).toBe(false)
      expect(canAccess(ctx('school_admin', []), it)).toBe(false)
    }
  })

  it('"Qabul hisoboti": leads.reports + leadsModule; leads.view yetmaydi; /leads/:id dan oldin', () => {
    expect(metaOf('lead-report').permission).toBe('leads.reports')
    expect(metaOf('lead-report').leadsModule).toBe(true)
    expect(go('lead-report', ctx('school_admin', ['leads.reports']))).toBe(true)
    expect(go('lead-report', ctx('school_admin', ['leads.view']))).toEqual({ name: 'forbidden' })
    expect(go('lead-report', ctx('school_admin', ['leads.reports'], false))).toEqual({
      name: 'forbidden',
    })
    expect(router.resolve('/leads/report').name).toBe('lead-report')
    expect(router.resolve('/leads/network').name).toBe('lead-report-network')
    expect(router.resolve('/leads/abc123').name).toBe('lead-profile')
  })

  it('"barcha maktablar": faqat superadmin, maktab sozlamasi shart emas', () => {
    expect(go('lead-report-network', ctx('superadmin', [], false))).toBe(true)
    expect(go('lead-report-network', ctx('school_admin', ['leads.reports']))).toEqual({
      name: 'forbidden',
    })
    const it = NAV_ITEMS.find((i) => i.name === 'lead-report-network')!
    expect(it.group).toBe('admission')
    const none = ctx('superadmin', [], false)
    // menyuda: faqat maktab tanlanmagan superadmin uchun
    expect(canAccess(none, it)).toBe(false)
    expect(canAccess({ ...none, isLeadsNetwork: () => true }, it)).toBe(true)
    expect(canAccess({ ...ctx('school_admin', []), isLeadsNetwork: () => true }, it)).toBe(false)
  })
})
