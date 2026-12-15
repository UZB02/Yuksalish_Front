<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { Check } from 'lucide-vue-next'
import type { MyLeadTask } from '@/api/leads.api'
import TaskCompleteModal from '@/components/leads/TaskCompleteModal.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { useMyLeadTasks } from '@/composables/useMyLeadTasks'
import { useAuthStore } from '@/stores/auth'
import { useLeadTasksStore } from '@/stores/leadTasks'
import { dueInfo, timeOf } from '@/utils/leads'

const { t } = useI18n()
const router = useRouter()
const auth = useAuthStore()
const badge = useLeadTasksStore()
const my = useMyLeadTasks()

const canManage = computed(() => auth.hasPermission('leads.manage'))
const GROUPS = ['overdue', 'today', 'tomorrow', 'week'] as const
const total = computed(() => GROUPS.reduce((n, g) => n + my.groups.value[g].length, 0))

const completing = ref<MyLeadTask | null>(null)
const now = new Date()
const words = {
  yesterday: t('leads.due.yesterday'),
  today: t('leads.due.today'),
  tomorrow: t('leads.due.tomorrow'),
}
/** Muddati o'tgan guruhda sana (kecha/sana), qolganlarda vaqt */
function whenLabel(x: MyLeadTask, group: (typeof GROUPS)[number]): string {
  if (group === 'overdue') {
    const d = dueInfo(x.dueAt, now, words)
    return new Date(x.dueAt).toDateString() === now.toDateString() ? timeOf(x.dueAt) : d.text
  }
  if (group === 'week') return `${dueInfo(x.dueAt, now, words).text} ${timeOf(x.dueAt)}`
  return timeOf(x.dueAt)
}

async function refresh() {
  await my.load()
  badge.set(my.counts.value.overdue)
}
async function onDone() {
  completing.value = null
  await refresh()
}
function open(leadId: string) {
  void router.push({ name: 'lead-profile', params: { id: leadId } })
}

onMounted(refresh)
</script>

<template>
  <div class="mx-auto max-w-4xl">
    <PageHeader :title="t('leads.tasks.title')" :description="t('leads.tasks.subtitle')" />

    <div
      v-if="my.error.value"
      class="rounded-xl border border-border bg-surface p-6 text-center"
      role="alert"
    >
      <p class="text-sm text-fg">{{ t('leads.loadError') }}</p>
      <BaseButton class="mt-3" variant="secondary" @click="refresh">{{
        t('common.retry')
      }}</BaseButton>
    </div>
    <div v-else-if="my.loading.value && total === 0" class="space-y-2">
      <Skeleton v-for="n in 4" :key="n" class="h-14 w-full" />
    </div>
    <EmptyState
      v-else-if="total === 0"
      :title="t('leads.tasks.empty')"
      :description="t('leads.tasks.emptyHint')"
    />
    <div v-else class="space-y-5">
      <section
        v-for="g in GROUPS"
        v-show="my.groups.value[g].length > 0"
        :key="g"
        :aria-labelledby="`grp-${g}`"
        :data-testid="`group-${g}`"
      >
        <h2
          :id="`grp-${g}`"
          class="mb-2 flex items-center gap-2 text-sm font-semibold"
          :class="g === 'overdue' ? 'text-danger' : 'text-fg'"
        >
          {{ t(`leads.tasks.groups.${g}`) }}
          <span
            class="rounded-full bg-surface-muted px-2 py-0.5 text-[13px] font-medium text-fg-muted"
            >{{ my.groups.value[g].length }}</span
          >
        </h2>
        <ul
          class="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface"
        >
          <li
            v-for="x in my.groups.value[g]"
            :key="x.id"
            class="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3"
            data-testid="task-row"
          >
            <span
              class="w-24 shrink-0 text-sm font-semibold"
              :class="g === 'overdue' ? 'text-danger' : 'text-fg'"
              >{{ whenLabel(x, g) }}</span
            >
            <div class="min-w-0 flex-1">
              <button
                type="button"
                class="block max-w-full truncate text-left text-sm font-medium text-fg hover:text-primary-700"
                @click="open(x.leadId)"
              >
                {{ x.lead.childFullName }}
              </button>
              <p class="truncate text-[13px] text-fg-muted">
                {{ t(`leads.taskTypes.${x.type}`)
                }}<template v-if="x.note"> · {{ x.note }}</template> ·
                {{ x.lead.phone }}
              </p>
            </div>
            <div class="flex shrink-0 gap-2">
              <BaseButton size="sm" variant="ghost" @click="open(x.leadId)">
                {{ t('leads.tasks.open') }}
              </BaseButton>
              <BaseButton
                v-if="canManage"
                size="sm"
                data-testid="task-done"
                @click="completing = x"
              >
                <Check class="h-4 w-4" aria-hidden="true" />{{ t('leads.tasks.done') }}
              </BaseButton>
            </div>
          </li>
        </ul>
      </section>
    </div>

    <TaskCompleteModal
      :task="completing"
      :subtitle="
        completing
          ? `${completing.lead.childFullName} · ${t(`leads.taskTypes.${completing.type}`)}`
          : undefined
      "
      @close="completing = null"
      @done="onDone"
      @already="onDone"
    />
  </div>
</template>
