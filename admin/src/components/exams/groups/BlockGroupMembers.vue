<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { History, Lock, Shuffle, TriangleAlert } from 'lucide-vue-next'
import { examsApi, type GroupScope } from '@/api/exams.api'
import type { BlockGroup, BlockGroupsView, BlockGroupSuggestion } from '@/api/types'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseCheckbox from '@/components/ui/BaseCheckbox.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { useConfirm } from '@/composables/useConfirm'
import { useToast } from '@/composables/useToast'
import { detailedErrorMessage } from '@/utils/errors'
import { evenSplit, matchSuggestion } from '@/utils/examGroups'

/**
 * Tanlangan guruh tarkibi: o'quvchilar ro'yxati (belgilash = shu guruhga). Boshqa guruhdagilar kulrang
 * (o'qituvchi ola olmaydi, tuzuvchi ko'chiradi), imtihonni boshlagan o'quvchi qulflangan.
 * "Oldingi imtihondan olish": taklif ko'rsatiladi, faqat tasdiqlangach yoziladi.
 */
const props = defineProps<{
  view: BlockGroupsView
  group: BlockGroup
  scope: GroupScope
  sessionId: string
  blockId: string
}>()
const emit = defineEmits<{ updated: [view: BlockGroupsView] }>()

const { t } = useI18n()
const toast = useToast()
const { confirm } = useConfirm()

const composer = computed(() => props.view.role === 'composer')
const editable = computed(() => props.group.canEdit && props.view.canAssign)

const checked = ref<Set<string>>(new Set())
const search = ref('')
const onlyUngrouped = ref(false)
const busy = ref(false)
watch(
  () => [props.group.id, props.view] as const,
  () => {
    checked.value = new Set(props.group.memberKeys)
  },
  { immediate: true },
)
const dirty = computed(() => {
  const cur = new Set(props.group.memberKeys)
  return cur.size !== checked.value.size || [...checked.value].some((k) => !cur.has(k))
})

const rows = computed(() => {
  const q = search.value.trim().toLocaleLowerCase('uz')
  return props.view.participants
    .filter((p) => !q || p.fullName.toLocaleLowerCase('uz').includes(q))
    .filter((p) => !onlyUngrouped.value || !p.groupId)
    .map((p) => {
      const inThis = checked.value.has(p.key)
      const other = !!p.groupId && p.groupId !== props.group.id
      const lockedOther = other && !composer.value
      return {
        ...p,
        inThis,
        other,
        disabled: !editable.value || p.started || lockedOther,
      }
    })
})

function toggle(key: string, on: boolean) {
  const next = new Set(checked.value)
  if (on) next.add(key)
  else next.delete(key)
  checked.value = next
}
function markUngrouped() {
  const next = new Set(checked.value)
  for (const p of props.view.participants) if (!p.groupId && !p.started) next.add(p.key)
  checked.value = next
}

async function save() {
  busy.value = true
  try {
    const v = await examsApi.updateBlockGroup(
      props.scope,
      props.sessionId,
      props.blockId,
      props.group.id,
      { memberKeys: [...checked.value] },
    )
    toast.success(t('examBlocks.groups.membersSaved'))
    emit('updated', v)
  } catch (e) {
    toast.error(detailedErrorMessage(e, t))
  } finally {
    busy.value = false
  }
}

// ---- Alifbo bo'yicha teng bo'lish (tuzuvchi) ----
async function splitEvenly() {
  const groups = props.view.groups
  if (groups.length < 2) return
  const ok = await confirm({
    title: t('examBlocks.groups.splitTitle'),
    message: t('examBlocks.groups.splitText', { n: groups.length }),
    confirmText: t('examBlocks.groups.splitConfirm'),
  })
  if (!ok) return
  busy.value = true
  try {
    const plan = evenSplit(
      props.view.participants,
      groups.map((g) => g.id),
    )
    const v = await examsApi.assignBlockGroups(
      props.scope,
      props.sessionId,
      props.blockId,
      plan.map((x) => ({ key: x.key, groupId: x.groupId })),
    )
    toast.success(t('examBlocks.groups.membersSaved'))
    emit('updated', v)
  } catch (e) {
    toast.error(detailedErrorMessage(e, t))
  } finally {
    busy.value = false
  }
}

// ---- Oldingi imtihondan olish ----
const suggestOpen = ref(false)
const suggestion = ref<BlockGroupSuggestion | null>(null)
async function openSuggest() {
  busy.value = true
  try {
    suggestion.value = await examsApi.suggestPreviousGroups(
      props.scope,
      props.sessionId,
      props.blockId,
    )
    suggestOpen.value = true
  } catch (e) {
    toast.error(detailedErrorMessage(e, t))
  } finally {
    busy.value = false
  }
}
/** Taklif satrlari: tuzuvchi uchun mavjud guruhga moslanadi (yoki yangi), o'qituvchi uchun hammasi shu guruhga */
const plan = computed(() => {
  const s = suggestion.value
  if (!s?.source) return []
  return matchSuggestion(s, props.view.groups).map((sg) => {
    const target = composer.value ? sg.targetId : props.group.id
    const usable = sg.matched.filter(
      (m) => composer.value || !m.currentGroupId || m.currentGroupId === props.group.id,
    )
    return { ...sg, target, usable, skipped: sg.matched.length - usable.length }
  })
})
const usableTotal = computed(() => plan.value.reduce((n, x) => n + x.usable.length, 0))
async function applySuggestion() {
  busy.value = true
  try {
    let v: BlockGroupsView | null = null
    for (const row of plan.value) {
      if (!row.usable.length) continue
      const keys = row.usable.map((m) => m.key)
      if (row.target) {
        const g = (v ?? props.view).groups.find((x) => x.id === row.target)
        const merged = [...new Set([...(g?.memberKeys ?? []), ...keys])]
        v = await examsApi.updateBlockGroup(props.scope, props.sessionId, props.blockId, row.target, {
          memberKeys: merged,
        })
      } else {
        v = await examsApi.createBlockGroup(props.scope, props.sessionId, props.blockId, {
          name: row.name,
          ...(row.teacherAvailable && row.teacherId ? { teacherId: row.teacherId } : {}),
          memberKeys: keys,
        })
      }
    }
    suggestOpen.value = false
    toast.success(t('examBlocks.groups.membersSaved'))
    if (v) emit('updated', v)
  } catch (e) {
    toast.error(detailedErrorMessage(e, t))
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div data-testid="group-members-panel">
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-border p-4">
      <div class="min-w-0">
        <h3 class="truncate font-semibold text-fg">
          {{ t('examBlocks.groups.membersTitle', { name: group.name }) }}
        </h3>
        <p class="text-xs text-fg-muted">
          {{ editable ? t('examBlocks.groups.membersHint') : t('examBlocks.groups.membersReadonly') }}
        </p>
      </div>
      <div v-if="editable" class="flex flex-wrap gap-2">
        <BaseButton
          variant="secondary"
          :loading="busy"
          data-testid="group-suggest"
          @click="openSuggest"
        >
          <History class="h-4 w-4" aria-hidden="true" />
          {{ t('examBlocks.groups.fromPrevious') }}
        </BaseButton>
        <BaseButton
          v-if="composer && view.groups.length > 1"
          variant="secondary"
          :disabled="busy"
          data-testid="group-split"
          @click="splitEvenly"
        >
          <Shuffle class="h-4 w-4" aria-hidden="true" />
          {{ t('examBlocks.groups.splitEven') }}
        </BaseButton>
      </div>
    </div>

    <p
      v-if="view.ungrouped > 0"
      class="m-4 mb-0 flex items-start gap-2 rounded-lg bg-warning-soft p-2.5 text-sm text-warning"
      data-testid="group-ungrouped-warning"
    >
      <TriangleAlert class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>
        <b>{{ t('examBlocks.groups.ungroupedN', { n: view.ungrouped }) }}</b>
        {{ t('examBlocks.groups.ungroupedHint') }}
      </span>
    </p>

    <div class="flex flex-wrap items-end gap-3 p-4 pb-0">
      <BaseInput
        v-model="search"
        class="min-w-0 flex-1 basis-48"
        :label="t('examBlocks.groups.search')"
        data-testid="group-search"
      />
      <BaseCheckbox
        v-model="onlyUngrouped"
        :label="t('examBlocks.groups.onlyUngrouped')"
        data-testid="group-only-ungrouped"
      />
      <BaseButton
        v-if="editable && view.ungrouped > 0"
        variant="secondary"
        size="sm"
        data-testid="group-mark-ungrouped"
        @click="markUngrouped"
      >
        {{ t('examBlocks.groups.markUngrouped') }}
      </BaseButton>
    </div>

    <p v-if="rows.length === 0" class="p-4 text-sm text-fg-muted">
      {{ t('examBlocks.groups.noParticipants') }}
    </p>
    <ul v-else class="grid gap-x-4 p-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="group-people">
      <li
        v-for="p in rows"
        :key="p.key"
        class="flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-sm"
        :class="p.other && !p.inThis ? 'text-fg-muted' : ''"
        :data-testid="`group-person-${p.key}`"
      >
        <BaseCheckbox
          :model-value="p.inThis"
          :disabled="p.disabled"
          :aria-label="p.fullName"
          @update:model-value="toggle(p.key, $event)"
        />
        <span class="min-w-0 flex-1 truncate" :title="p.fullName">
          {{ p.fullName }}
          <span v-if="p.className" class="text-xs text-fg-muted">· {{ p.className }}</span>
        </span>
        <Lock
          v-if="p.started"
          class="h-3.5 w-3.5 shrink-0 text-fg-muted"
          :aria-label="t('examBlocks.groups.started')"
          role="img"
        />
        <BaseBadge v-else-if="p.other" tone="neutral">{{ p.groupName }}</BaseBadge>
        <BaseBadge v-else-if="!p.groupId && !p.inThis" tone="warning">
          {{ t('examBlocks.groups.ungroupedBadge') }}
        </BaseBadge>
      </li>
    </ul>

    <div
      v-if="editable"
      class="sticky bottom-0 flex items-center justify-between gap-2 border-t border-border bg-surface p-3"
    >
      <span class="text-xs text-fg-muted">
        {{ t('examBlocks.groups.selectedN', { n: checked.size }) }}
      </span>
      <BaseButton :disabled="!dirty" :loading="busy" data-testid="group-members-save" @click="save">
        {{ t('common.save') }}
      </BaseButton>
    </div>

    <BaseModal
      :open="suggestOpen"
      :title="t('examBlocks.groups.suggestTitle')"
      size="lg"
      @close="suggestOpen = false"
    >
      <div v-if="!suggestion?.source" class="text-sm text-fg-muted" data-testid="suggest-none">
        {{ t('examBlocks.groups.suggestNone') }}
      </div>
      <div v-else class="space-y-3" data-testid="suggest-list">
        <p class="text-sm text-fg-muted">
          {{ t('examBlocks.groups.suggestFrom', { title: suggestion.source.title }) }}
        </p>
        <ul class="space-y-2">
          <li
            v-for="(row, i) in plan"
            :key="i"
            class="rounded-lg border border-border p-3 text-sm"
            :data-testid="`suggest-row-${i}`"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="font-medium text-fg">{{ row.name }}</span>
              <BaseBadge :tone="row.target ? 'neutral' : 'primary'">
                {{ row.target ? t('examBlocks.groups.suggestExisting') : t('examBlocks.groups.suggestNew') }}
              </BaseBadge>
            </div>
            <p class="mt-1 text-xs text-fg-muted">
              {{ t('examBlocks.groups.suggestCounts', { n: row.usable.length, m: row.missing.length }) }}
              <template v-if="row.skipped">
                · {{ t('examBlocks.groups.suggestSkipped', { n: row.skipped }) }}
              </template>
            </p>
          </li>
        </ul>
      </div>
      <template #footer>
        <BaseButton variant="secondary" @click="suggestOpen = false">
          {{ t('common.cancel') }}
        </BaseButton>
        <BaseButton
          v-if="suggestion?.source"
          :disabled="usableTotal === 0"
          :loading="busy"
          data-testid="suggest-apply"
          @click="applySuggestion"
        >
          {{ t('examBlocks.groups.suggestApply', { n: usableTotal }) }}
        </BaseButton>
      </template>
    </BaseModal>
  </div>
</template>
