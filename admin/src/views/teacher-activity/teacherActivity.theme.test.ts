import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Tungi mavzu: yangi faollik fayllari faqat rang tokenlaridan (surface, fg, border, primary, success,
 * warning, danger) foydalanishi kerak. Qattiq oq/qora/kul palitra klasslari tungi mavzuda buziladi.
 */
const ROOTS = [
  join(__dirname),
  join(__dirname, '../../components/teacherActivity'),
  join(__dirname, '../settings'),
]
const FILES = ROOTS.flatMap((dir) =>
  readdirSync(dir)
    .filter(
      (f) => f.endsWith('.vue') && /Activity|Warning|Calendar|Leave|Trend|Period|Detail/.test(f),
    )
    .map((f) => join(dir, f)),
)
const BAD =
  /\b(?:bg|text|border|ring|stroke|fill|divide)-(?:white|black|gray|slate|zinc|neutral|stone)(?:-\d{2,3})?\b/

describe('faollik: tungi mavzu', () => {
  it('fayllar topildi', () => {
    expect(FILES.length).toBeGreaterThanOrEqual(10)
  })
  it.each(FILES.map((f) => [f.split(/[\\/]/).slice(-2).join('/'), f]))(
    '%s: qattiq palitra klasslari yo`q',
    (_name, file) => {
      const src = readFileSync(file as string, 'utf8')
      const m = BAD.exec(src.replace(/text-white/g, ''))
      expect(m?.[0] ?? null).toBeNull()
    },
  )
  it('grafik chizig`i va chegara tokenlardan', () => {
    const src = readFileSync(join(ROOTS[1]!, 'TrendChart.vue'), 'utf8')
    expect(src).toContain('stroke-primary-600')
    expect(src).toContain('stroke-warning')
    expect(src).toContain('stroke-border')
  })
})
