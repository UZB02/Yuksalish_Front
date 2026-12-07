import { describe, expect, it } from 'vitest'
import type { RouteMeta } from 'vue-router'
import type { Role } from '@/api/types'
import { NAV_ITEMS } from '@/constants/navigation'
import { FINANCE_PERMISSIONS } from '@/constants/permissions'
import router from './index'
import { canAccess, resolveAccess, type AccessContext } from './guards'

function ctx(role: Role | null, permissions: string[] = [], financeEnabled = true): AccessContext {
  return {
    isAuthenticated: role !== null,
    hasRole: (roles) => !roles || roles.length === 0 || (role !== null && roles.includes(role)),
    hasPermission: (p) => !p || role === 'superadmin' || permissions.includes(p),
    isFinanceEnabled: () => financeEnabled,
  }
}
const metaOf = (name: string): RouteMeta =>
  router.getRoutes().find((r) => r.name === name)?.meta as RouteMeta
const item = NAV_ITEMS.find((i) => i.name === 'finance-cash')!
const go = (name: string, c: AccessContext) =>
  resolveAccess({ name, fullPath: `/${name}`, meta: metaOf(name) }, c)

describe('Moliya marshrutlari va menyu bandi', () => {
  it('marshrutlar ro`yxatda: Kassa (har qanday finance.*) va o`quvchi kartasi (finance.view)', () => {
    expect(metaOf('finance-cash').anyPermission).toEqual([...FINANCE_PERMISSIONS])
    expect(metaOf('finance-student').permission).toBe('finance.view')
    expect(metaOf('finance-cash').financeModule).toBe(true)
    expect(metaOf('finance-student').financeModule).toBe(true)
  })

  it('menyu bandi: finance.* ruxsati bo`lsa va moliya yoqilgan bo`lsa ko`rinadi', () => {
    for (const p of FINANCE_PERMISSIONS)
      expect(canAccess(ctx('school_admin', [p]), item), p).toBe(true)
  })

  it('ruxsatsiz (finance.* yo`q) admin va o`qituvchi uchun yashirin', () => {
    expect(canAccess(ctx('school_admin', ['dashboard.view', 'students.view']), item)).toBe(false)
    expect(canAccess(ctx('teacher', ['dashboard.view', 'attendance.take']), item)).toBe(false)
  })

  it('maktabda finance.enabled=false: ruxsat bo`lsa ham yashirin va marshrut yopiq', () => {
    const c = ctx('school_admin', ['finance.cash', 'finance.view'], false)
    expect(canAccess(c, item)).toBe(false)
    expect(go('finance-cash', c)).toEqual({ name: 'forbidden' })
    expect(go('finance-student', c)).toEqual({ name: 'forbidden' })
  })

  it('superadmin: moliya o`chiq bo`lsa ham band va sahifa ochiladi (sahifa izoh beradi)', () => {
    const c = ctx('superadmin', [], false)
    expect(canAccess(c, item)).toBe(true)
    expect(go('finance-cash', c)).toBe(true)
    expect(go('finance-student', c)).toBe(true)
  })

  it('route guard ruxsat bo`yicha: kassir kartaga (finance.view) kira olmaydi, kirmagan login ga', () => {
    expect(go('finance-cash', ctx('school_admin', ['finance.cash']))).toBe(true)
    expect(go('finance-student', ctx('school_admin', ['finance.cash']))).toEqual({
      name: 'forbidden',
    })
    expect(go('finance-student', ctx('school_admin', ['finance.view']))).toBe(true)
    expect(go('finance-cash', ctx('school_admin', ['students.view']))).toEqual({
      name: 'forbidden',
    })
    expect(go('finance-cash', ctx(null))).toMatchObject({ name: 'login' })
  })

  it('teacher roli moliyaga kira olmaydi (finance ruxsati berilmagan)', () => {
    expect(go('finance-cash', ctx('teacher', ['attendance.take']))).toEqual({ name: 'forbidden' })
  })
})
