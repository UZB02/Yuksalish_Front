<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import ClassesReportPanel from '@/components/finance/reports/ClassesReportPanel.vue'
import DailyReportPanel from '@/components/finance/reports/DailyReportPanel.vue'
import DiscountsReportPanel from '@/components/finance/reports/DiscountsReportPanel.vue'
import MonthlyReportPanel from '@/components/finance/reports/MonthlyReportPanel.vue'
import FinanceNotices from '@/components/finance/FinanceNotices.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useFinanceAccess } from '@/composables/useFinanceAccess'

const TABS = ['daily', 'monthly', 'classes', 'discounts'] as const
type Tab = (typeof TABS)[number]

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const access = useFinanceAccess()

const asTab = (v: unknown): Tab => (TABS.includes(v as Tab) ? (v as Tab) : 'daily')
const tab = ref<Tab>(asTab(route.query.tab))
const tabEls = ref<HTMLButtonElement[]>([])

function select(next: Tab, focus = false) {
  tab.value = next
  void router.replace({ query: { ...route.query, tab: next } })
  if (focus) tabEls.value[TABS.indexOf(next)]?.focus()
}
function onKey(e: KeyboardEvent) {
  const i = TABS.indexOf(tab.value)
  let n = i
  if (e.key === 'ArrowRight') n = (i + 1) % TABS.length
  else if (e.key === 'ArrowLeft') n = (i - 1 + TABS.length) % TABS.length
  else if (e.key === 'Home') n = 0
  else if (e.key === 'End') n = TABS.length - 1
  else return
  e.preventDefault()
  select(TABS[n]!, true)
}
const panels = computed(() => ({
  daily: DailyReportPanel,
  monthly: MonthlyReportPanel,
  classes: ClassesReportPanel,
  discounts: DiscountsReportPanel,
}))
</script>

<template>
  <div>
    <PageHeader :title="t('finance.reports.title')" :description="t('finance.reports.subtitle')" />

    <FinanceNotices />

    <template v-if="!access.needsSchool.value">
      <div class="mb-4 overflow-x-auto overflow-y-hidden border-b border-border">
        <div
          role="tablist"
          :aria-label="t('finance.reports.title')"
          class="flex min-w-max gap-1"
          @keydown="onKey"
        >
          <button
            v-for="(k, i) in TABS"
            :id="`reports-tab-${k}`"
            :key="k"
            :ref="(el) => (tabEls[i] = el as HTMLButtonElement)"
            type="button"
            role="tab"
            :aria-selected="tab === k"
            :aria-controls="`reports-panel-${k}`"
            :tabindex="tab === k ? 0 : -1"
            class="-mb-px min-h-10 whitespace-nowrap border-b-2 px-4 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
            :class="
              tab === k
                ? 'border-primary-600 text-primary-700'
                : 'border-transparent text-fg-muted hover:text-fg'
            "
            :data-testid="`reports-tab-${k}`"
            @click="select(k)"
          >
            {{ t(`finance.reports.tabs.${k}`) }}
          </button>
        </div>
      </div>
      <div
        :id="`reports-panel-${tab}`"
        role="tabpanel"
        :aria-labelledby="`reports-tab-${tab}`"
        tabindex="0"
        class="focus:outline-none"
      >
        <component :is="panels[tab]" :key="tab" />
      </div>
    </template>
  </div>
</template>
