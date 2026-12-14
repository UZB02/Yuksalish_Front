import { describe, expect, it } from 'vitest'
import { canAccess, type AccessContext } from '@/router/guards'
import type { Role } from '@/api/types'
import { NAV_ITEMS } from './navigation'

const ctx = (
  role: Role,
  permissions: string[],
): Pick<AccessContext, 'hasRole' | 'hasPermission'> => ({
  hasRole: (roles) => !roles || roles.length === 0 || roles.includes(role),
  hasPermission: (p) => !p || role === 'superadmin' || permissions.includes(p),
})
const visible = (role: Role, permissions: string[] = []) =>
  NAV_ITEMS.filter((i) => canAccess(ctx(role, permissions), i)).map((i) => i.name)

describe('Faollik menyusi: ruxsat bo`yicha ko`rinish', () => {
  it('superadmin: Barcha maktablar va maktab sahifasi', () => {
    const v = visible('superadmin')
    expect(v).toContain('teacher-activity-network')
    expect(v).toContain('teacher-activity')
    expect(v).not.toContain('my-activity')
  })
  it('school_admin: faqat teachers.activity bilan', () => {
    expect(visible('school_admin', [])).not.toContain('teacher-activity')
    expect(visible('school_admin', ['teachers.manage'])).not.toContain('teacher-activity')
    expect(visible('school_admin', ['teachers.activity'])).toContain('teacher-activity')
    expect(visible('school_admin', ['teachers.activity'])).not.toContain('teacher-activity-network')
  })
  it('o`qituvchi: faqat "Mening faolligim"', () => {
    const v = visible('teacher', ['teachers.activity'])
    expect(v).toContain('my-activity')
    expect(v).not.toContain('teacher-activity')
    expect(v).not.toContain('teacher-activity-network')
  })
  it('zaxira ruxsatlar ro`yxatida teachers.activity bor', async () => {
    const { FALLBACK_PERMISSIONS } = await import('./permissions')
    const p = FALLBACK_PERMISSIONS.find((x) => x.key === 'teachers.activity')
    expect(p?.roles).toEqual(['school_admin'])
  })
})
