import { describe, expect, it } from 'vitest'
import type { RouteMeta } from 'vue-router'
import type { Role } from '@/api/types'
import { NAV_ITEMS } from '@/constants/navigation'
import { PERMISSIONS } from '@/constants/permissions'
import { canAccess, resolveAccess, type AccessContext } from './guards'

function ctx(role: Role, permissions: string[] = []): AccessContext {
  return {
    isAuthenticated: true,
    hasRole: (roles) => !roles || roles.length === 0 || roles.includes(role),
    hasPermission: (p) => !p || role === 'superadmin' || permissions.includes(p),
  }
}

const parentsRoute = {
  name: 'parents',
  fullPath: '/parents',
  meta: {
    anyPermission: [
      PERMISSIONS.PARENTS_MANAGE,
      PERMISSIONS.PARENTS_ANNOUNCE,
      PERMISSIONS.PARENTS_ANNOUNCE_CLASS,
    ],
  } as RouteMeta,
}

describe("/parents: e'lon yuboruvchi ham kira oladi", () => {
  it('manage, announce yoki announce.class bilan ruxsat; boshqasi yopiq', () => {
    expect(resolveAccess(parentsRoute, ctx('superadmin'))).toBe(true)
    expect(resolveAccess(parentsRoute, ctx('school_admin', ['parents.manage']))).toBe(true)
    expect(resolveAccess(parentsRoute, ctx('school_admin', ['parents.announce']))).toBe(true)
    expect(resolveAccess(parentsRoute, ctx('teacher', ['parents.announce.class']))).toBe(true)
    expect(resolveAccess(parentsRoute, ctx('teacher', ['scores.create']))).toEqual({
      name: 'forbidden',
    })
  })

  it("menyuda 'Ota-onalar' o'sha ruxsatlar bilan ko'rinadi", () => {
    const has = (c: AccessContext) =>
      NAV_ITEMS.filter((i) => canAccess(c, i)).some((i) => i.name === 'parents')
    expect(has(ctx('teacher', ['parents.announce.class']))).toBe(true)
    expect(has(ctx('teacher', ['scores.create']))).toBe(false)
  })
})
