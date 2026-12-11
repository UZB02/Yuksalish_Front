<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { TriangleAlert } from 'lucide-vue-next'
import { examsApi } from '@/api/exams.api'
import type { BlockGroupsView } from '@/api/types'
import BaseButton from '@/components/ui/BaseButton.vue'
import { useToast } from '@/composables/useToast'
import { detailedErrorMessage } from '@/utils/errors'

/**
 * Tuzuvchi uchun: guruhli bloklarda guruhsiz qolgan o'quvchilarni bir bosishda guruhga qo'yish
 * (`PUT .../groups/assign`; imtihon rejalashtirilgan/ochiq bo'lsa ham, boshlamagan o'quvchi uchun).
 * Guruhsiz o'quvchi yo'q bo'lsa hech narsa ko'rinmaydi.
 */
const props = defineProps<{
  sessionId: string
  /** Guruhli bloklar (id va nomi) */
  blocks: { id: string; title: string }[]
  /** Tashqaridan o'zgarganini bildiradi (ishtirokchi qo'shildi): qayta yuklanadi */
  version?: number
}>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const toast = useToast()

const views = ref<Record<string, BlockGroupsView>>({})
const busy = ref('')
const MAX_SHOWN = 8

async function load() {
  const next: Record<string, BlockGroupsView> = {}
  await Promise.all(
    props.blocks.map(async (b) => {
      try {
        next[b.id] = await examsApi.blockGroups('session', props.sessionId, b.id)
      } catch {
        /* ruxsat yo'q yoki blok topilmadi: shu blok ko'rsatilmaydi */
      }
    }),
  )
  views.value = next
}
watch(() => [props.sessionId, props.blocks.map((b) => b.id).join(','), props.version], load, {
  immediate: true,
})

const items = computed(() =>
  props.blocks
    .map((b) => {
      const v = views.value[b.id]
      if (!v || !v.canAssign || v.groups.length === 0) return null
      const people = v.participants.filter((p) => !p.groupId && !p.started)
      return people.length ? { id: b.id, title: b.title, v, people } : null
    })
    .filter((x): x is NonNullable<typeof x> => !!x),
)

async function assign(blockId: string, keys: string[], groupId: string) {
  busy.value = blockId
  try {
    views.value = {
      ...views.value,
      [blockId]: await examsApi.assignBlockGroups(
        'session',
        props.sessionId,
        blockId,
        keys.map((key) => ({ key, groupId })),
      ),
    }
    emit('changed')
  } catch (e) {
    toast.error(detailedErrorMessage(e, t))
  } finally {
    busy.value = ''
  }
}
</script>

<template>
  <section
    v-if="items.length"
    class="mb-3 space-y-3 rounded-xl border border-warning bg-warning-soft/40 p-4"
    data-testid="ungrouped-assign"
    :aria-label="t('examBlocks.groups.assignTitle')"
  >
    <div v-for="it in items" :key="it.id" :data-testid="`ungrouped-block-${it.id}`">
      <p class="flex items-start gap-2 text-sm font-medium text-warning">
        <TriangleAlert class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          {{ t('examBlocks.groups.assignHead', { block: it.title, n: it.people.length }) }}
        </span>
      </p>
      <p class="mt-0.5 text-xs text-fg-muted">{{ t('examBlocks.groups.assignHint') }}</p>
      <ul class="mt-2 divide-y divide-border rounded-lg border border-border bg-surface">
        <li
          v-for="p in it.people.slice(0, MAX_SHOWN)"
          :key="p.key"
          class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
          :data-testid="`ungrouped-person-${p.key}`"
        >
          <span class="min-w-0 truncate text-fg">
            {{ p.fullName }}
            <span v-if="p.className" class="text-xs text-fg-muted">· {{ p.className }}</span>
          </span>
          <span class="flex flex-wrap gap-1">
            <BaseButton
              v-for="g in it.v.groups"
              :key="g.id"
              size="sm"
              variant="secondary"
              :disabled="busy === it.id"
              :data-testid="`ungrouped-put-${p.key}-${g.id}`"
              @click="assign(it.id, [p.key], g.id)"
            >
              {{ g.name }}
            </BaseButton>
          </span>
        </li>
      </ul>
      <div class="mt-2 flex flex-wrap items-center gap-2 text-xs text-fg-muted">
        <span v-if="it.people.length > MAX_SHOWN">
          {{ t('examBlocks.groups.assignMore', { n: it.people.length - MAX_SHOWN }) }}
        </span>
        <span>{{ t('examBlocks.groups.assignAll') }}</span>
        <BaseButton
          v-for="g in it.v.groups"
          :key="g.id"
          size="sm"
          variant="ghost"
          :disabled="busy === it.id"
          :data-testid="`ungrouped-all-${it.id}-${g.id}`"
          @click="
            assign(
              it.id,
              it.people.map((x) => x.key),
              g.id,
            )
          "
        >
          {{ g.name }}
        </BaseButton>
      </div>
    </div>
  </section>
</template>
