<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { NavItem } from '@/constants/navigation'
import { useAuthStore } from '@/stores/auth'
import { useExamAssignmentsStore } from '@/stores/examAssignments'
import { useFinanceSettingsStore } from '@/stores/financeSettings'
import { useLeadTasksStore } from '@/stores/leadTasks'

const props = defineProps<{
  item: NavItem
  /** Ixcham (faqat ikonka) rejim: tooltip va aria-label qo'shiladi */
  rail?: boolean
  /** Guruh ichidagi band: biroz ichkariroq */
  nested?: boolean
}>()

const { t } = useI18n()
/** "Mening imtihon vazifalarim" yonida: menga biriktirilgan va hali to'ldirilmagan fanlar soni */
const examAssignments = useExamAssignmentsStore()
/** Superadmin: maktabda moliya o'chiq bo'lsa band izoh bilan ko'rinadi */
const auth = useAuthStore()
const finance = useFinanceSettingsStore()
const financeOff = computed(
  () => !!props.item.financeModule && auth.isSuperadmin && finance.loaded && !finance.enabled,
)
const leadTasks = useLeadTasksStore()
const badge = computed(() => (props.item.name === 'exam-tasks' ? examAssignments.pending : 0))
</script>

<template>
  <RouterLink
    :to="{ name: item.name }"
    class="flex items-center gap-3 rounded-lg text-sm font-medium text-fg-muted transition-colors hover:bg-surface-muted hover:text-fg"
    :class="[nested ? 'py-2 pl-4 pr-3' : 'px-3 py-2.5', rail && 'lg:justify-center lg:px-0']"
    :title="rail ? t(item.labelKey) : undefined"
    :aria-label="rail ? t(item.labelKey) : undefined"
    active-class="!bg-primary-50 !text-primary-700"
  >
    <component :is="item.icon" class="h-5 w-5 shrink-0" aria-hidden="true" />
    <span :class="rail && 'lg:hidden'" data-testid="nav-label">{{ t(item.labelKey) }}</span>
    <span
      v-if="financeOff"
      class="ml-auto rounded-full bg-surface-muted px-2 py-0.5 text-xs font-medium text-fg-muted"
      :class="rail && 'lg:hidden'"
      :title="t('finance.disabled.navTitle')"
      data-testid="nav-finance-off"
    >
      {{ t('finance.disabled.navBadge') }}
    </span>
    <span
      v-if="item.name === 'lead-tasks' && leadTasks.overdue > 0"
      class="ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-danger px-1.5 text-xs font-semibold text-white"
      :class="rail && 'lg:absolute lg:right-1 lg:top-1 lg:ml-0'"
      :title="t('leads.tasks.overdueBadgeTitle', { n: leadTasks.overdue })"
      data-testid="nav-lead-badge"
    >
      {{ leadTasks.overdue }}
    </span>
    <span
      v-if="badge > 0"
      class="ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-warning px-1.5 text-xs font-semibold text-white"
      :class="rail && 'lg:absolute lg:right-1 lg:top-1 lg:ml-0'"
      :title="t('examFlow.badgeTitle', { n: badge })"
      data-testid="nav-badge"
    >
      {{ badge }}
    </span>
  </RouterLink>
</template>
