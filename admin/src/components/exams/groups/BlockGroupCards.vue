<script setup lang="ts">
import {
  ArrowLeftRight,
  FileText,
  FileUp,
  Library,
  Pencil,
  Plus,
  User,
  Check,
} from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import type { BlockGroup } from '@/api/types'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import { groupIsFull, groupQuestionLabel } from '@/utils/examGroups'

/**
 * Fan bloki guruhlari kartochkalari: nom, o'qituvchi, o'quvchilar soni, savollar soni (teng bo'lsa `N/maqsad`), holat va usul belgisi (Bank / Fayl).
 * Kartochka tanlanadi; "Guruh qo'shish" tugmasi (ruxsat bo'lsa), tahrirlash va usulni almashtirish tugmalari (guruhni tahrirlay oladiganga).
 * Usul: `g.content` (samarali); eski serverda yo'q bo'lsa `points` berilgan = fayl rejimi.
 */
const props = defineProps<{
  groups: BlockGroup[]
  selectedId: string | null
  equal: boolean
  target: number
  canAdd: boolean
  /** Fayl + kalit rejimi: guruh bo'yicha umumiy ball va to'liqlik (kalit xulosasidan) */
  points?: Record<string, { points: number; complete: boolean }>
  /** Usulni almashtirish tugmasi ko'rinadi (blok qulflanmagan bo'lsa); ruxsat guruh bo'yicha `canEdit` */
  canSwitch?: boolean
}>()
const emit = defineEmits<{
  select: [id: string]
  add: []
  edit: [id: string]
  'switch-content': [id: string]
}>()
const { t } = useI18n()
/** Guruhning samarali usuli */
const modeOf = (g: BlockGroup) =>
  g.content ?? (props.points && Object.keys(props.points).length ? 'file' : 'bank')
/** "Yetarli": fayl guruhida kalit to'liqligi, bank guruhida savollar soni */
const isFull = (g: BlockGroup) =>
  modeOf(g) === 'file'
    ? !!props.points?.[g.id]?.complete
    : groupIsFull(g, props.equal, props.target)
const qLabel = (g: BlockGroup) =>
  groupQuestionLabel(g, props.equal, modeOf(g) === 'file' ? 0 : props.target)
</script>

<template>
  <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-testid="group-cards">
    <div v-for="g in groups" :key="g.id" class="relative min-w-0">
      <button
        type="button"
        class="block h-full w-full min-w-0 rounded-xl border p-3 text-left"
        :class="
          selectedId === g.id
            ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/30'
            : 'border-border bg-surface hover:bg-surface-muted'
        "
        :aria-pressed="selectedId === g.id"
        :data-testid="`group-card-${g.id}`"
        @click="emit('select', g.id)"
      >
        <span class="flex items-center justify-between gap-2 pr-8">
          <span class="min-w-0 truncate font-semibold text-fg">{{ g.name }}</span>
          <BaseBadge :tone="isFull(g) ? 'success' : 'warning'">
            <Check v-if="isFull(g)" class="h-3 w-3" aria-hidden="true" />
            {{ t(isFull(g) ? 'examBlocks.groups.full' : 'examBlocks.groups.collecting') }}
          </BaseBadge>
        </span>
        <span class="mt-0.5 block truncate text-sm text-fg-muted" data-testid="group-teacher">
          {{ g.teacherName ?? t('examBlocks.groups.noTeacher') }}
          <template v-if="g.mine">· {{ t('examBlocks.groups.you') }}</template>
        </span>
        <span class="mt-2 flex flex-wrap gap-x-3 gap-y-1 pr-8 text-xs">
          <BaseBadge
            tone="neutral"
            :data-testid="`group-method-${g.id}`"
            :data-method="modeOf(g)"
            :title="g.ownContent === null ? t('examBlocks.groups.methodDefault') : undefined"
          >
            <FileUp v-if="modeOf(g) === 'file'" class="h-3 w-3" aria-hidden="true" />
            <Library v-else class="h-3 w-3" aria-hidden="true" />
            {{
              t(
                modeOf(g) === 'file'
                  ? 'examBlocks.groups.methodFile'
                  : 'examBlocks.groups.methodBank',
              )
            }}
          </BaseBadge>
          <span class="inline-flex items-center gap-1 text-fg" data-testid="group-members">
            <User class="h-3.5 w-3.5" aria-hidden="true" />
            {{ t('examBlocks.groups.studentsN', { n: g.memberCount }) }}
          </span>
          <span
            class="inline-flex items-center gap-1"
            :class="isFull(g) ? 'text-success' : 'text-warning'"
            data-testid="group-questions"
          >
            <FileText class="h-3.5 w-3.5" aria-hidden="true" />
            {{ qLabel(g) }} {{ t('examBlocks.myBlock.questionsUnit') }}
            <template v-if="modeOf(g) === 'file' && points?.[g.id]"
              >· {{ points[g.id]!.points }} {{ t('examBlocks.groups.pointsUnit') }}</template
            >
          </span>
        </span>
      </button>
      <button
        v-if="g.canEdit"
        type="button"
        class="absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-md text-fg-muted hover:bg-surface-muted hover:text-fg"
        :aria-label="t('examBlocks.groups.edit', { name: g.name })"
        :title="t('examBlocks.groups.edit', { name: g.name })"
        :data-testid="`group-edit-${g.id}`"
        @click="emit('edit', g.id)"
      >
        <Pencil class="h-4 w-4" aria-hidden="true" />
      </button>
      <button
        v-if="canSwitch && g.canEdit"
        type="button"
        class="absolute bottom-2 right-2 inline-flex h-7 w-7 items-center justify-center rounded-md text-fg-muted hover:bg-surface-muted hover:text-fg"
        :aria-label="t('examBlocks.groups.switchMethod', { name: g.name })"
        :title="t('examBlocks.groups.switchMethod', { name: g.name })"
        :data-testid="`group-switch-${g.id}`"
        @click="emit('switch-content', g.id)"
      >
        <ArrowLeftRight class="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
    <button
      v-if="canAdd"
      type="button"
      class="flex min-h-[4.5rem] items-center justify-center gap-1.5 rounded-xl border border-dashed border-border p-3 text-sm text-fg-muted hover:bg-surface-muted hover:text-fg"
      data-testid="group-add"
      @click="emit('add')"
    >
      <Plus class="h-4 w-4" aria-hidden="true" />
      {{ t('examBlocks.groups.add') }}
    </button>
  </div>
</template>
