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

describe('Moliya F3.2 marshrutlari: Shartnomalar va Tariflar', () => {
  const navOf = (name: string) => NAV_ITEMS.find((i) => i.name === name)!

  it('meta: shartnomalar va shartnoma sahifasi — finance.view; tariflar — view yoki manage', () => {
    expect(metaOf('finance-contracts').permission).toBe('finance.view')
    expect(metaOf('finance-contract').permission).toBe('finance.view')
    expect(metaOf('finance-fee-plans').anyPermission).toEqual(['finance.view', 'finance.manage'])
    for (const n of ['finance-contracts', 'finance-contract', 'finance-fee-plans'])
      expect(metaOf(n).financeModule, n).toBe(true)
  })

  it('finance.view: shartnomalar va tariflar ochiladi', () => {
    const c = ctx('school_admin', ['finance.view'])
    expect(go('finance-contracts', c)).toBe(true)
    expect(go('finance-contract', c)).toBe(true)
    expect(go('finance-fee-plans', c)).toBe(true)
  })

  it('finance.manage (view yo`q): tariflar ochiladi, shartnomalar yopiq', () => {
    const c = ctx('school_admin', ['finance.manage'])
    expect(go('finance-fee-plans', c)).toBe(true)
    expect(go('finance-contracts', c)).toEqual({ name: 'forbidden' })
    expect(go('finance-contract', c)).toEqual({ name: 'forbidden' })
  })

  it('faqat kassir (finance.cash) yoki hisobot egasi: yangi sahifalar yopiq', () => {
    for (const p of ['finance.cash', 'finance.reports', 'finance.approve']) {
      const c = ctx('school_admin', [p])
      for (const n of ['finance-contracts', 'finance-contract', 'finance-fee-plans'])
        expect(go(n, c), `${p} ${n}`).toEqual({ name: 'forbidden' })
    }
  })

  it('maktabda finance.enabled=false: yopiq; kirmagan — login ga; teacher — yopiq', () => {
    const off = ctx('school_admin', ['finance.view', 'finance.manage'], false)
    for (const n of ['finance-contracts', 'finance-contract', 'finance-fee-plans'])
      expect(go(n, off), n).toEqual({ name: 'forbidden' })
    expect(go('finance-contracts', ctx(null))).toMatchObject({ name: 'login' })
    expect(go('finance-fee-plans', ctx('teacher', ['attendance.take']))).toEqual({
      name: 'forbidden',
    })
  })

  it('superadmin: moliya o`chiq bo`lsa ham ochiladi', () => {
    const c = ctx('superadmin', [], false)
    for (const n of ['finance-contracts', 'finance-contract', 'finance-fee-plans'])
      expect(go(n, c), n).toBe(true)
  })

  it('menyu: Shartnomalar (view) va Tariflar (view|manage), moliya o`chiq bo`lsa yashirin', () => {
    expect(canAccess(ctx('school_admin', ['finance.view']), navOf('finance-contracts'))).toBe(true)
    expect(canAccess(ctx('school_admin', ['finance.manage']), navOf('finance-contracts'))).toBe(
      false,
    )
    expect(canAccess(ctx('school_admin', ['finance.manage']), navOf('finance-fee-plans'))).toBe(
      true,
    )
    expect(canAccess(ctx('school_admin', ['finance.cash']), navOf('finance-fee-plans'))).toBe(false)
    const off = ctx('school_admin', ['finance.view'], false)
    expect(canAccess(off, navOf('finance-contracts'))).toBe(false)
    expect(canAccess(off, navOf('finance-fee-plans'))).toBe(false)
  })

  it('Kassa bandi /finance/contracts da faol bo`lib qolmaydi', () => {
    expect(navOf('finance-cash').activePrefixes).not.toContain('/finance')
    expect(navOf('finance-contracts').activePrefixes).toContain('/finance/contracts')
  })
})
