import type {
  BlockGroup,
  BlockGroupParticipant,
  BlockGroupSuggestion,
  ExamResultRow,
} from '@/api/types'

/**
 * Guruhli bloklardagi guruhsiz o'quvchilar soni (har blok uchun: ishtirokchilar − guruh a'zolari yig'indisi).
 * Guruhsiz blokda 0. Sessiya ro'yxati/sarlavhasi uchun (aniq ro'yxat `GET .../groups` da).
 */
export function ungroupedTotal(
  blocks:
    { groupsEnabled?: boolean; groups?: { memberCount: number }[]; legacy?: boolean }[] | undefined,
  participantsCount: number,
): number {
  let n = 0
  for (const b of blocks ?? []) {
    if (b.legacy || !b.groupsEnabled) continue
    const members = (b.groups ?? []).reduce((sum, g) => sum + g.memberCount, 0)
    n += Math.max(0, participantsCount - members)
  }
  return n
}

/** Guruh savollari "yetarli"mi: teng rejimda maqsadga yetgan, aks holda kamida bitta savol */
export function groupIsFull(g: Pick<BlockGroup, 'questionCount'>, equal: boolean, target: number) {
  return equal && target > 0 ? g.questionCount >= target : g.questionCount > 0
}

/** Kartochkadagi savollar soni: teng bo'lsa "N/maqsad", aks holda "N" */
export function groupQuestionLabel(
  g: Pick<BlockGroup, 'questionCount'>,
  equal: boolean,
  target: number,
) {
  return equal && target > 0 ? `${g.questionCount}/${target}` : String(g.questionCount)
}

/** Ishtirokchilarni alifbo tartibida guruhlarga teng bo'lib chiqadi (boshlaganlar o'zgarmaydi) */
export function evenSplit(
  people: Pick<BlockGroupParticipant, 'key' | 'fullName' | 'started'>[],
  groupIds: string[],
): { key: string; groupId: string }[] {
  if (!groupIds.length) return []
  const list = people
    .filter((p) => !p.started)
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'uz'))
  const per = Math.ceil(list.length / groupIds.length)
  return list.map((p, i) => ({
    key: p.key,
    groupId: groupIds[Math.min(groupIds.length - 1, Math.floor(i / per))]!,
  }))
}

/** "Oldingi imtihondan olish" taklifini mavjud guruhlarga moslaydi (nom yoki o'qituvchi bo'yicha) */
export function matchSuggestion(
  s: BlockGroupSuggestion,
  groups: Pick<BlockGroup, 'id' | 'name' | 'teacherId'>[],
) {
  const norm = (x: string) => x.trim().toLocaleLowerCase('uz')
  return s.groups.map((sg) => {
    const target =
      groups.find((g) => norm(g.name) === norm(sg.name)) ??
      (sg.teacherId ? groups.find((g) => g.teacherId === sg.teacherId) : undefined) ??
      null
    return { ...sg, targetId: target?.id ?? null }
  })
}

/** Natijalar: guruhli blok(lar) nomlari ro'yxati (filtr uchun), bo'sh bo'lsa guruh ustuni ko'rinmaydi */
export function resultGroupOptions(rows: Pick<ExamResultRow, 'groups'>[]) {
  const seen = new Map<string, string>()
  for (const r of rows)
    for (const g of r.groups ?? []) if (!seen.has(g.groupId)) seen.set(g.groupId, g.name)
  return [...seen].map(([id, name]) => ({ id, name }))
}
