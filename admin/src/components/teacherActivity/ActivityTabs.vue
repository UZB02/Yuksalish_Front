<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

defineProps<{ candidates?: number }>()
const { t } = useI18n()
const route = useRoute()

const TABS = [
  { name: 'teacher-activity', labelKey: 'teacherActivity.tabs.overview' },
  { name: 'teacher-activity-weeks', labelKey: 'teacherActivity.tabs.weeks' },
  { name: 'teacher-activity-warnings', labelKey: 'teacherActivity.tabs.warnings' },
  { name: 'teacher-activity-calendar', labelKey: 'teacherActivity.tabs.calendar' },
] as const
</script>

<template>
  <nav
    class="mb-4 flex gap-1 overflow-x-auto border-b border-border"
    :aria-label="t('teacherActivity.tabs.label')"
    data-testid="activity-tabs"
  >
    <RouterLink
      v-for="tab in TABS"
      :key="tab.name"
      :to="{ name: tab.name }"
      class="-mb-px inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
      :class="
        route.name === tab.name
          ? 'border-primary-600 text-primary-700'
          : 'border-transparent text-fg-muted hover:text-fg'
      "
      :aria-current="route.name === tab.name ? 'page' : undefined"
      :data-testid="`activity-tab-${tab.name}`"
    >
      {{ t(tab.labelKey) }}
      <span
        v-if="tab.name === 'teacher-activity-warnings' && candidates"
        class="rounded-full bg-warning-soft px-1.5 text-xs text-warning"
        data-testid="activity-tab-count"
        >{{ candidates }}</span
      >
    </RouterLink>
  </nav>
</template>
