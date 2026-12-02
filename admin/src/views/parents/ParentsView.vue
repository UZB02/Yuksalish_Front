<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { storeToRefs } from 'pinia'
import { FileSpreadsheet, Phone } from 'lucide-vue-next'
import NeedsSchool from '@/components/domain/NeedsSchool.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useNeedsSchool } from '@/composables/useNeedsSchool'
import { useSchoolContextStore } from '@/stores/school-context'
import ParentsPanel from './ParentsPanel.vue'
import ParentsCoveragePanel from './ParentsCoveragePanel.vue'
import { ref } from 'vue'

const { t } = useI18n()
const needsSchool = useNeedsSchool()
const { schoolId } = storeToRefs(useSchoolContextStore())
const wizardOpen = ref(false)
const importOpen = ref(false)
const tab = ref<'links' | 'coverage'>('links')
const tabs = [
  { key: 'links', label: 'parents.tabs.links' },
  { key: 'coverage', label: 'parents.tabs.coverage' },
] as const
</script>

<template>
  <PageHeader :title="t('parents.title')" :description="t('parents.description')">
    <template v-if="!needsSchool && tab === 'links'" #actions>
      <BaseButton variant="secondary" data-testid="open-from-phone" @click="wizardOpen = true">
        <Phone class="h-4 w-4" aria-hidden="true" /> {{ t('parents.actions.fromPhone') }}
      </BaseButton>
      <BaseButton variant="secondary" data-testid="open-excel-import" @click="importOpen = true">
        <FileSpreadsheet class="h-4 w-4" aria-hidden="true" />
        {{ t('parents.actions.excelImport') }}
      </BaseButton>
    </template>
  </PageHeader>
  <NeedsSchool v-if="needsSchool" />
  <div
    v-if="!needsSchool"
    class="mb-4 flex gap-1 overflow-x-auto"
    role="tablist"
    :aria-label="t('parents.tabs.label')"
  >
    <button
      v-for="x in tabs"
      :key="x.key"
      type="button"
      role="tab"
      :aria-selected="tab === x.key"
      class="h-9 whitespace-nowrap rounded-lg px-3 text-sm font-medium"
      :class="tab === x.key ? 'bg-primary-100 text-primary-700' : 'text-fg-muted hover:text-fg'"
      :data-testid="`parents-tab-${x.key}`"
      @click="tab = x.key"
    >
      {{ t(x.label) }}
    </button>
  </div>
  <!-- Maktab o'zgarganda panel qayta yaratiladi. Alohida shart: yuqoridagi tablar `v-if` zanjiriga qo'shilib ketmasin -->
  <template v-if="!needsSchool">
    <ParentsCoveragePanel v-if="tab === 'coverage'" :key="`cov-${schoolId ?? 'own'}`" />
    <ParentsPanel
      v-else
      :key="`links-${schoolId ?? 'own'}`"
      v-model:wizard-open="wizardOpen"
      v-model:import-open="importOpen"
    />
  </template>
</template>
