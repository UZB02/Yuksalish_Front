<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { storeToRefs } from 'pinia'
import { Phone } from 'lucide-vue-next'
import NeedsSchool from '@/components/domain/NeedsSchool.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useNeedsSchool } from '@/composables/useNeedsSchool'
import { useSchoolContextStore } from '@/stores/school-context'
import ParentsPanel from './ParentsPanel.vue'
import { ref } from 'vue'

const { t } = useI18n()
const needsSchool = useNeedsSchool()
const { schoolId } = storeToRefs(useSchoolContextStore())
const wizardOpen = ref(false)
</script>

<template>
  <PageHeader :title="t('parents.title')" :description="t('parents.description')">
    <template v-if="!needsSchool" #actions>
      <BaseButton variant="secondary" data-testid="open-from-phone" @click="wizardOpen = true">
        <Phone class="h-4 w-4" aria-hidden="true" /> {{ t('parents.actions.fromPhone') }}
      </BaseButton>
    </template>
  </PageHeader>
  <NeedsSchool v-if="needsSchool" />
  <!-- Maktab o'zgarganda panel qayta yaratiladi -->
  <ParentsPanel v-else :key="schoolId ?? 'own'" v-model:wizard-open="wizardOpen" />
</template>
