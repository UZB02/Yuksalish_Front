import { describe, expect, it } from 'vitest'
import type { RouteMeta } from 'vue-router'
import type { Role } from '@/api/types'
import router from './index'
import { resolveAccess, type AccessContext } from './guards'

const ctx = (role: Role, permissions: string[]): AccessContext => ({
  isAuthenticated: true,
  hasRole: (roles) => !roles || roles.length === 0 || roles.includes(role),
  hasPermission: (p) => !p || role === 'superadmin' || permissions.includes(p),
})
const metaOf = (name: string): RouteMeta =>
  router.getRoutes().find((r) => r.name === name)?.meta as RouteMeta
const go = (name: string, c: AccessContext) =>
  resolveAccess({ name, fullPath: `/${name}`, meta: metaOf(name) }, c)

describe('Faollik sahifalari: kirish', () => {
  it('marshrutlar ro`yxatda', () => {
    for (const n of [
      'teacher-activity',
      'teacher-activity-network',
      'teacher-activity-warnings',
      'teacher-activity-calendar',
      'my-activity',
    ]) {
      expect(metaOf(n), n).toBeTruthy()
    }
  })
  it('maktab sahifalari: teachers.activity ruxsati shart', () => {
    for (const n of [
      'teacher-activity',
      'teacher-activity-warnings',
      'teacher-activity-calendar',
    ]) {
      expect(go(n, ctx('school_admin', [])), n).toEqual({ name: 'forbidden' })
      expect(go(n, ctx('school_admin', ['teachers.manage'])), n).toEqual({ name: 'forbidden' })
      expect(go(n, ctx('school_admin', ['teachers.activity'])), n).toBe(true)
      expect(go(n, ctx('superadmin', [])), n).toBe(true)
      expect(go(n, ctx('teacher', ['teachers.activity'])), n).toEqual({ name: 'forbidden' })
    }
  })
  it('Barcha maktablar faqat superadminga', () => {
    expect(go('teacher-activity-network', ctx('superadmin', []))).toBe(true)
    expect(go('teacher-activity-network', ctx('school_admin', ['teachers.activity']))).toEqual({
      name: 'forbidden',
    })
  })
  it('Mening faolligim faqat o`qituvchiga', () => {
    expect(go('my-activity', ctx('teacher', []))).toBe(true)
    expect(go('my-activity', ctx('school_admin', ['teachers.activity']))).toEqual({
      name: 'forbidden',
    })
    expect(go('my-activity', ctx('superadmin', []))).toEqual({ name: 'forbidden' })
  })
})
