import { describe, expect, it } from 'vitest'
import {
  evenSplit,
  groupIsFull,
  groupQuestionLabel,
  matchSuggestion,
  resultGroupOptions,
  ungroupedTotal,
} from './examGroups'
import { examFlow } from './examFlow'

describe('guruhsiz o`quvchilar va imtihon holati', () => {
  const approved = {
    status: 'ready' as const,
    readyBy: 'composer' as const,
    contributors: ['t1'],
    count: 2,
    targetCount: 2,
  }
  const grouped = (members: number[]) => ({
    ...approved,
    groupsEnabled: true,
    groups: members.map((memberCount) => ({ memberCount })),
  })

  it('ungroupedTotal: faqat guruhli bloklar, manfiy bo`lmaydi', () => {
    expect(ungroupedTotal([grouped([5, 4])], 10)).toBe(1)
    expect(ungroupedTotal([grouped([5, 5])], 10)).toBe(0)
    expect(ungroupedTotal([{ ...approved, legacy: false }, grouped([])], 3)).toBe(3)
    expect(ungroupedTotal([{ ...approved, groupsEnabled: false }], 10)).toBe(0)
    expect(ungroupedTotal(undefined, 10)).toBe(0)
  })

  it('hamma fan tasdiqlangan, lekin guruhsiz bor: "ready" emas, "needs_groups"', () => {
    const f = (members: number[]) =>
      examFlow({ status: 'draft', participantsCount: 10, blocks: [grouped(members) as never] })
    expect(f([5, 4]).pill).toBe('needs_groups')
    expect(f([5, 4]).stages.find((x) => x.key === 'participants')!.state).not.toBe('done')
    expect(f([5, 5]).pill).toBe('ready')
    // guruhsiz blokli imtihon o'zgarmaydi
    expect(
      examFlow({ status: 'draft', participantsCount: 10, blocks: [approved as never] }).pill,
    ).toBe('ready')
  })
})

describe('guruh kartochkasi hisoblari', () => {
  it('teng rejimda N/maqsad, aks holda faqat N', () => {
    expect(groupQuestionLabel({ questionCount: 8 }, true, 10)).toBe('8/10')
    expect(groupQuestionLabel({ questionCount: 8 }, false, 10)).toBe('8')
    expect(groupQuestionLabel({ questionCount: 8 }, true, 0)).toBe('8')
  })
  it('"yetarli": teng rejimda maqsadga yetgan, erkin rejimda kamida bitta savol', () => {
    expect(groupIsFull({ questionCount: 9 }, true, 10)).toBe(false)
    expect(groupIsFull({ questionCount: 10 }, true, 10)).toBe(true)
    expect(groupIsFull({ questionCount: 1 }, false, 10)).toBe(true)
    expect(groupIsFull({ questionCount: 0 }, false, 10)).toBe(false)
  })
})

describe('evenSplit', () => {
  it('alifbo bo`yicha teng bo`ladi, boshlaganlar tushmaydi', () => {
    const ppl = ['Dilnoza', 'Anvar', 'Bekzod', 'Zarina', 'Otabek'].map((n, i) => ({
      key: `k${i}`,
      fullName: n,
      started: n === 'Otabek',
    }))
    const r = evenSplit(ppl, ['g1', 'g2'])
    expect(r.map((x) => x.key)).toEqual(['k1', 'k2', 'k0', 'k3'])
    expect(r.map((x) => x.groupId)).toEqual(['g1', 'g1', 'g2', 'g2'])
    expect(evenSplit(ppl, [])).toEqual([])
  })
})

describe('matchSuggestion', () => {
  it('guruhni nomi yoki o`qituvchisi bo`yicha moslaydi, topilmasa yangi', () => {
    const s = {
      source: { sessionId: 's', title: 'T', blockId: 'b', scheduledStart: '' },
      groups: [
        { name: '1-guruh', teacherId: 'a', teacherAvailable: true, matched: [], missing: [] },
        { name: 'Boshqa', teacherId: 't2', teacherAvailable: true, matched: [], missing: [] },
        { name: 'Yangi', teacherId: null, teacherAvailable: false, matched: [], missing: [] },
      ],
    }
    const r = matchSuggestion(s, [
      { id: 'g1', name: '1-GURUH', teacherId: null },
      { id: 'g2', name: 'Ikkinchi', teacherId: 't2' },
    ])
    expect(r.map((x) => x.targetId)).toEqual(['g1', 'g2', null])
  })
})

describe('resultGroupOptions', () => {
  it('guruhlar yo`q bo`lsa bo`sh; bor bo`lsa takrorsiz', () => {
    expect(resultGroupOptions([{}, {}])).toEqual([])
    const g = (id: string, name: string) => ({ blockId: 'b', groupId: id, name })
    expect(
      resultGroupOptions([{ groups: [g('1', 'A')] }, { groups: [g('1', 'A'), g('2', 'B')] }]),
    ).toEqual([
      { id: '1', name: 'A' },
      { id: '2', name: 'B' },
    ])
  })
})
