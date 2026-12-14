<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Pencil, Plus, Trash2 } from 'lucide-vue-next'
import { teacherActivityApi, type CalendarEntry, type LeaveEntry } from '@/api/teacherActivity.api'
import ActivityTabs from '@/components/teacherActivity/ActivityTabs.vue'
import CalendarModal from '@/components/teacherActivity/CalendarModal.vue'
import LeaveModal from '@/components/teacherActivity/LeaveModal.vue'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { useConfirm } from '@/composables/useConfirm'
import { useNeedsSchool } from '@/composables/useNeedsSchool'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import { useSchoolContextStore } from '@/stores/school-context'
import { todayTashkent } from '@/utils/scoring'
import { activityErrorMessage, rangeLabel } from '@/utils/teacherActivity'

const { t } = useI18n()
const toast = useToast()
const { confirm } = useConfirm()
const auth = useAuthStore()
const schoolCtx = useSchoolContextStore()
const needsSchool = useNeedsSchool()
const today = todayTashkent()

type Tab = 'calendar' | 'leaves'
const tab = ref<Tab>('calendar')
const calendar = ref<CalendarEntry[]>([])
const leaves = ref<LeaveEntry[]>([])
const loaded = ref({ calendar: false, leaves: false })
const error = ref('')
const loading = ref(false)

/** Umumiy (global) yozuvni faqat superadmin tahrirlaydi; maktab yozuvini ikkalasi */
const canEdit = (e: CalendarEntry) => e.scope === 'school' || auth.isSuperadmin
const canSchool = computed(() => !needsSchool.value)

async function loadCalendar() {
  try {
    calendar.value = await teacherActivityApi.calendar()
    loaded.value.calendar = true
  } catch (e) {
    error.value = activityErrorMessage(e, t)
  }
}
async function loadLeaves() {
  if (needsSchool.value) return
  try {
    leaves.value = await teacherActivityApi.leaves()
    loaded.value.leaves = true
  } catch (e) {
    error.value = activityErrorMessage(e, t)
  }
}
async function load() {
  loading.value = true
  error.value = ''
  loaded.value = { calendar: false, leaves: false }
  await Promise.all([loadCalendar(), loadLeaves()])
  loading.value = false
}
onMounted(load)
watch(() => schoolCtx.schoolId, load)

// ---- Kalendar ----
const calModal = ref<{ open: boolean; entry: CalendarEntry | null }>({ open: false, entry: null })
const openCal = (entry: CalendarEntry | null = null) => (calModal.value = { open: true, entry })
async function removeCal(e: CalendarEntry) {
  const ok = await confirm({
    title: t('teacherActivity.calendar.deleteTitle'),
    message: t('teacherActivity.calendar.deleteText', { title: e.title }),
    confirmText: t('common.delete'),
    variant: 'danger',
  })
  if (!ok) return
  try {
    await teacherActivityApi.removeCalendar(e.id)
    toast.success(t('teacherActivity.calendar.deleted'))
    await loadCalendar()
  } catch (err) {
    toast.error(activityErrorMessage(err, t))
    await loadCalendar()
  }
}
function onCalSaved() {
  calModal.value.open = false
  void loadCalendar()
}

// ---- Ta'tillar ----
const leaveModal = ref<{ open: boolean; entry: LeaveEntry | null }>({ open: false, entry: null })
const openLeave = (entry: LeaveEntry | null = null) => (leaveModal.value = { open: true, entry })
async function removeLeave(l: LeaveEntry) {
  const ok = await confirm({
    title: t('teacherActivity.leaves.deleteTitle'),
    message: t('teacherActivity.leaves.deleteText', { name: l.teacherName ?? '' }),
    confirmText: t('common.delete'),
    variant: 'danger',
  })
  if (!ok) return
  try {
    await teacherActivityApi.removeLeave(l.id)
    toast.success(t('teacherActivity.leaves.deleted'))
    await loadLeaves()
  } catch (err) {
    toast.error(activityErrorMessage(err, t))
    await loadLeaves()
  }
}
function onLeaveSaved() {
  leaveModal.value.open = false
  void loadLeaves()
}

const KIND_TONE = {
  holiday: 'primary',
  vacation: 'info',
  exam_week: 'warning',
  other: 'neutral',
} as const
const TABS: Tab[] = ['calendar', 'leaves']
</script>

<template>
  <div>
    <PageHeader
      :title="t('teacherActivity.title')"
      :description="t('teacherActivity.calendar.subtitle')"
    >
      <template #actions>
        <BaseButton v-if="tab === 'calendar'" data-testid="calendar-add" @click="openCal()">
          <Plus class="h-4 w-4" aria-hidden="true" />
          {{ t('teacherActivity.calendar.add') }}
        </BaseButton>
        <BaseButton v-else :disabled="needsSchool" data-testid="leave-add" @click="openLeave()">
          <Plus class="h-4 w-4" aria-hidden="true" />
          {{ t('teacherActivity.leaves.add') }}
        </BaseButton>
      </template>
    </PageHeader>

    <ActivityTabs />

    <div
      class="mb-4 inline-flex rounded-lg border border-border bg-surface p-0.5"
      role="tablist"
      :aria-label="t('teacherActivity.calendar.title')"
    >
      <button
        v-for="k in TABS"
        :id="`tab-${k}`"
        :key="k"
        type="button"
        role="tab"
        :aria-selected="tab === k"
        :aria-controls="`panel-${k}`"
        class="rounded-md px-4 py-1.5 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
        :class="
          tab === k
            ? 'bg-primary-600 text-white'
            : 'text-fg-muted hover:bg-surface-muted hover:text-fg'
        "
        :data-testid="`tab-${k}`"
        @click="tab = k"
      >
        {{ t(`teacherActivity.calendar.tab.${k}`) }}
      </button>
    </div>

    <EmptyState v-if="error" :title="t('teacherActivity.loadFailed')" :description="error">
      <BaseButton data-testid="calendar-retry" @click="load">{{ t('common.retry') }}</BaseButton>
    </EmptyState>

    <!-- Kalendar -->
    <section
      v-else-if="tab === 'calendar'"
      id="panel-calendar"
      role="tabpanel"
      aria-labelledby="tab-calendar"
    >
      <div v-if="!loaded.calendar" class="space-y-3" role="status">
        <span class="sr-only">{{ t('common.loading') }}</span>
        <Skeleton v-for="i in 3" :key="i" class="h-12" />
      </div>
      <EmptyState
        v-else-if="calendar.length === 0"
        :title="t('teacherActivity.calendar.empty')"
        :description="t('teacherActivity.calendar.emptyHint')"
        data-testid="calendar-empty"
      />
      <div v-else class="overflow-hidden rounded-xl border border-border bg-surface shadow-card">
        <div class="overflow-x-auto">
          <table class="w-full min-w-[640px] text-left text-sm" data-testid="calendar-table">
            <caption class="sr-only">
              {{
                t('teacherActivity.calendar.title')
              }}
            </caption>
            <thead>
              <tr class="border-b border-border text-xs text-fg-muted">
                <th scope="col" class="px-4 py-2 font-medium">
                  {{ t('teacherActivity.calendar.dates') }}
                </th>
                <th scope="col" class="px-3 py-2 font-medium">
                  {{ t('teacherActivity.calendar.titleLabel') }}
                </th>
                <th scope="col" class="px-3 py-2 font-medium">
                  {{ t('teacherActivity.calendar.kindLabel') }}
                </th>
                <th scope="col" class="px-3 py-2 font-medium">
                  {{ t('teacherActivity.calendar.scopeLabel') }}
                </th>
                <th scope="col" class="px-3 py-2 text-right font-medium">
                  {{ t('common.actions') }}
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              <tr v-for="e in calendar" :key="e.id" :data-testid="`calendar-row-${e.id}`">
                <td class="whitespace-nowrap px-4 py-2.5 tabular-nums text-fg">
                  {{ rangeLabel(e.from, e.to) }}
                </td>
                <td class="px-3 py-2.5 font-medium text-fg">{{ e.title }}</td>
                <td class="px-3 py-2.5">
                  <BaseBadge :tone="KIND_TONE[e.kind]">{{
                    t(`teacherActivity.calendar.kind.${e.kind}`)
                  }}</BaseBadge>
                </td>
                <td class="px-3 py-2.5">
                  <BaseBadge
                    :tone="e.scope === 'global' ? 'info' : 'neutral'"
                    :data-testid="`scope-${e.id}`"
                  >
                    {{ t(`teacherActivity.calendar.scope.${e.scope}`) }}
                  </BaseBadge>
                </td>
                <td class="px-3 py-2.5">
                  <div v-if="canEdit(e)" class="flex justify-end gap-1">
                    <BaseButton
                      size="sm"
                      variant="ghost"
                      :aria-label="t('common.edit') + ': ' + e.title"
                      :data-testid="`calendar-edit-${e.id}`"
                      @click="openCal(e)"
                    >
                      <Pencil class="h-4 w-4" aria-hidden="true" />
                    </BaseButton>
                    <BaseButton
                      size="sm"
                      variant="ghost"
                      :aria-label="t('common.delete') + ': ' + e.title"
                      :data-testid="`calendar-delete-${e.id}`"
                      @click="removeCal(e)"
                    >
                      <Trash2 class="h-4 w-4 text-danger" aria-hidden="true" />
                    </BaseButton>
                  </div>
                  <p
                    v-else
                    class="text-right text-xs text-fg-muted"
                    :data-testid="`calendar-readonly-${e.id}`"
                  >
                    {{ t('teacherActivity.calendar.readOnly') }}
                  </p>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- Ta'tillar -->
    <section v-else id="panel-leaves" role="tabpanel" aria-labelledby="tab-leaves">
      <EmptyState
        v-if="needsSchool"
        :title="t('teacherActivity.needSchool')"
        :description="t('teacherActivity.leaves.needSchoolHint')"
        data-testid="leaves-need-school"
      />
      <div v-else-if="!loaded.leaves" class="space-y-3" role="status">
        <span class="sr-only">{{ t('common.loading') }}</span>
        <Skeleton v-for="i in 3" :key="i" class="h-12" />
      </div>
      <EmptyState
        v-else-if="leaves.length === 0"
        :title="t('teacherActivity.leaves.empty')"
        :description="t('teacherActivity.leaves.emptyHint')"
        data-testid="leaves-empty"
      />
      <div v-else class="overflow-hidden rounded-xl border border-border bg-surface shadow-card">
        <div class="overflow-x-auto">
          <table class="w-full min-w-[640px] text-left text-sm" data-testid="leaves-table">
            <caption class="sr-only">
              {{
                t('teacherActivity.leaves.title')
              }}
            </caption>
            <thead>
              <tr class="border-b border-border text-xs text-fg-muted">
                <th scope="col" class="px-4 py-2 font-medium">
                  {{ t('teacherActivity.leaves.teacher') }}
                </th>
                <th scope="col" class="px-3 py-2 font-medium">
                  {{ t('teacherActivity.calendar.dates') }}
                </th>
                <th scope="col" class="px-3 py-2 font-medium">
                  {{ t('teacherActivity.leaves.reason') }}
                </th>
                <th scope="col" class="px-3 py-2 text-right font-medium">
                  {{ t('common.actions') }}
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              <tr v-for="l in leaves" :key="l.id" :data-testid="`leave-row-${l.id}`">
                <td class="px-4 py-2.5 font-medium text-fg">{{ l.teacherName ?? '—' }}</td>
                <td class="whitespace-nowrap px-3 py-2.5 tabular-nums text-fg">
                  {{ rangeLabel(l.from, l.to) }}
                </td>
                <td class="px-3 py-2.5 text-fg-muted">{{ l.reason ?? '—' }}</td>
                <td class="px-3 py-2.5">
                  <div class="flex justify-end gap-1">
                    <BaseButton
                      size="sm"
                      variant="ghost"
                      :aria-label="t('common.edit') + ': ' + (l.teacherName ?? '')"
                      :data-testid="`leave-edit-${l.id}`"
                      @click="openLeave(l)"
                    >
                      <Pencil class="h-4 w-4" aria-hidden="true" />
                    </BaseButton>
                    <BaseButton
                      size="sm"
                      variant="ghost"
                      :aria-label="t('common.delete') + ': ' + (l.teacherName ?? '')"
                      :data-testid="`leave-delete-${l.id}`"
                      @click="removeLeave(l)"
                    >
                      <Trash2 class="h-4 w-4 text-danger" aria-hidden="true" />
                    </BaseButton>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <CalendarModal
      :open="calModal.open"
      :entry="calModal.entry"
      :can-global="auth.isSuperadmin"
      :can-school="canSchool"
      :default-date="today"
      @close="calModal.open = false"
      @saved="onCalSaved"
    />
    <LeaveModal
      :open="leaveModal.open"
      :entry="leaveModal.entry"
      :default-date="today"
      @close="leaveModal.open = false"
      @saved="onLeaveSaved"
    />
  </div>
</template>
