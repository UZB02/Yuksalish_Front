import { describe, expect, it } from 'vitest'
import { guardDecision, routes } from './index'

const to = (meta: Record<string, unknown>) => ({ meta, fullPath: '/x' }) as never

describe('router guard', () => {
  it("kirmagan foydalanuvchi himoyalangan sahifadan /login ga yo'naltiriladi", () => {
    expect(guardDecision(to({}), false)).toBe('/login')
  })
  it("kirgan foydalanuvchi himoyalangan sahifani ko'radi", () => {
    expect(guardDecision(to({}), true)).toBeNull()
  })
  it("kirgan foydalanuvchi kirish sahifasidan bosh sahifaga o'tadi", () => {
    expect(guardDecision(to({ guest: true }), true)).toBe('/')
    expect(guardDecision(to({ guest: true }), false)).toBeNull()
  })
  it('shartlar sahifasi hamma uchun ochiq', () => {
    expect(guardDecision(to({ open: true }), false)).toBeNull()
    expect(guardDecision(to({ open: true }), true)).toBeNull()
  })
  it('/install kirishsiz ham, kirgan holda ham ochiladi', () => {
    const r = routes.find((x) => x.path === '/install')
    expect(r?.meta?.open).toBe(true)
    expect(guardDecision(to(r?.meta ?? {}), false)).toBeNull()
    expect(guardDecision(to(r?.meta ?? {}), true)).toBeNull()
  })
  it('marshrutlar: login/activate guest, terms open', () => {
    const by = (n: string) => routes.find((r) => r.name === n)
    expect(by('login')?.meta?.guest).toBe(true)
    expect(by('activate')?.meta?.guest).toBe(true)
    expect(by('terms')?.meta?.open).toBe(true)
    expect(by('install')?.meta?.open).toBe(true)
  })
})
