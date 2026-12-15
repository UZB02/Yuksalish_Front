<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { Download } from 'lucide-vue-next'
import { LEAD_SOURCES, type LeadSource } from '@/api/leads.api'
import LeadCostModal from '@/components/leads/report/LeadCostModal.vue'
import LeadDemandCard from '@/components/leads/report/LeadDemandCard.vue'
import LeadFunnelCard from '@/components/leads/report/LeadFunnelCard.vue'
import LeadPeriodFilter from '@/components/leads/report/LeadPeriodFilter.vue'
import LeadPlanCard from '@/components/leads/report/LeadPlanCard.vue'
import LeadSourcesCard from '@/components/leads/report/LeadSourcesCard.vue'
import LeadStaffCard from '@/components/leads/report/LeadStaffCard.vue'
import LeadTargetsModal from '@/components/leads/report/LeadTargetsModal.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseSelect, { type SelectOption } from '@/components/ui/BaseSelect.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import { useLeadReport } from '@/composables/useLeadReport'
import { useNeedsSchool } from '@/composables/useNeedsSchool'
import { useAuthStore } from '@/stores/auth'

const { t } = useI18n()
const router = useRouter()
const auth = useAuthStore()
const needsSchool = useNeedsSchool()

const r = useLeadReport(computed(() => !needsSchool.value))
const costOpen = ref(false)
const targetsOpen = ref(false)

// Superadmin maktab tanlovini olib tashlasa: "Barcha maktablar" ko'rinishiga
watch(
  needsSchool,
  (v) => {
    if (v) void router.replace({ name: 'lead-report-network' })
  },
  { immediate: true },
)

const yearOptions = computed<SelectOption[]>(() => [
  { value: '', label: t('leads.report.filters.activeYear') },
  ...r.years.value.map((y) => ({ value: y.id, label: y.name })),
])
const ownerOptions = computed<SelectOption[]>(() => [
  { value: '', label: t('leads.report.filters.allOwners') },
  ...[...r.owners.value].map(([value, label]) => ({ value, label })),
])
const sourceOptions = computed<SelectOption[]>(() => [
  { value: '', label: t('leads.report.filters.allSources') },
  ...LEAD_SOURCES.map((s) => ({ value: s, label: t(`leads.sources.${s}`) })),
])

const canEditPlan = computed(() => auth.isSuperadmin && !!r.data.value?.plan.academicYear)
const initial = computed(() => r.loading.value && !r.data.value)
</script>

<template>
  <div v-if="!needsSchool">
    <PageHeader :title="t('leads.report.title')" :description="t('leads.report.subtitle')">
      <template #actions>
        <BaseButton
          variant="secondary"
          :loading="r.exporting.value"
          :disabled="!r.data.value"
          data-testid="export"
          @click="r.exportXlsx"
        >
          <Download class="h-4 w-4" aria-hidden="true" />{{ t('leads.report.export') }}
        </BaseButton>
      </template>
    </PageHeader>

    <!-- Filtrlar -->
    <div
      class="mb-4 flex flex-wrap items-end gap-2"
      role="group"
      :aria-label="t('leads.report.filters.title')"
      data-testid="filters"
    >
      <BaseSelect
        v-model="r.yearId.value"
        :options="yearOptions"
        :aria-label="t('leads.report.filters.year')"
        class="w-48"
        data-testid="year-select"
      />
      <LeadPeriodFilter
        v-model:preset="r.periodKey.value"
        v-model:from="r.customFrom.value"
        v-model:to="r.customTo.value"
        with-year
        :error="r.periodError.value"
      />
      <BaseSelect
        v-model="r.ownerId.value"
        :options="ownerOptions"
        :aria-label="t('leads.report.filters.owner')"
        class="w-48"
        data-testid="owner-select"
      />
      <BaseSelect
        :model-value="r.source.value"
        :options="sourceOptions"
        :aria-label="t('leads.report.filters.source')"
        class="w-44"
        data-testid="source-select"
        @update:model-value="r.source.value = $event as '' | LeadSource"
      />
    </div>
    <p class="mb-4 text-[13px] text-fg-muted" data-testid="definitions">
      {{ t('leads.report.definitions') }}
    </p>

    <div v-if="initial" class="space-y-3" data-testid="loading" aria-busy="true">
      <Skeleton class="h-48 w-full" />
      <Skeleton class="h-64 w-full" />
    </div>
    <div
      v-else-if="r.error.value"
      class="rounded-xl border border-danger/40 bg-surface p-6 text-center"
      role="alert"
      data-testid="error"
    >
      <p class="text-sm text-danger">{{ r.error.value }}</p>
      <BaseButton class="mt-3" variant="secondary" @click="r.load">{{
        t('common.retry')
      }}</BaseButton>
    </div>
    <p
      v-else-if="!r.data.value"
      class="rounded-xl border border-border bg-surface p-6 text-center text-sm text-fg-muted"
      data-testid="no-period"
    >
      {{ t('leads.report.noPeriod') }}
    </p>
    <div
      v-else
      class="space-y-4"
      :class="r.loading.value ? 'opacity-60' : ''"
      data-testid="content"
    >
      <div class="grid gap-4 xl:grid-cols-2">
        <LeadPlanCard
          :plan="r.data.value.plan"
          :can-edit="canEditPlan"
          @edit="targetsOpen = true"
        />
        <LeadFunnelCard :funnel="r.data.value.funnel" :lost-reasons="r.data.value.lostReasons" />
      </div>
      <LeadSourcesCard :sources="r.data.value.sources" can-cost @cost="costOpen = true" />
      <LeadStaffCard :staff="r.data.value.staff" />
      <LeadDemandCard :demand="r.data.value.demand" />
    </div>

    <LeadCostModal :open="costOpen" @close="costOpen = false" @changed="r.load" />
    <LeadTargetsModal
      v-if="r.data.value"
      :open="targetsOpen"
      :plan="r.data.value.plan"
      @close="targetsOpen = false"
      @saved="((targetsOpen = false), r.load())"
    />
  </div>
</template>
