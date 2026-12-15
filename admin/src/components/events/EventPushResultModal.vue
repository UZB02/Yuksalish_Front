<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { PushToExamResult } from '@/api/admissionEvents.api'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'

/** "Imtihonga qo'shish" natijasi: qo'shildi / o'tkazib yuborildi / nomzod yaratildi / xatolar */
defineProps<{ open: boolean; result: PushToExamResult | null }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
</script>

<template>
  <BaseModal :open="open" :title="t('leads.events.exam.resultTitle')" @close="emit('close')">
    <div v-if="result" class="space-y-3 text-sm" data-testid="push-result">
      <dl class="grid grid-cols-2 gap-2">
        <div class="rounded-lg bg-surface-muted px-3 py-2">
          <dt class="text-[13px] text-fg-muted">{{ t('leads.events.exam.added') }}</dt>
          <dd class="text-xl font-semibold text-success" data-testid="push-added">
            {{ result.added }}
          </dd>
        </div>
        <div class="rounded-lg bg-surface-muted px-3 py-2">
          <dt class="text-[13px] text-fg-muted">{{ t('leads.events.exam.skipped') }}</dt>
          <dd class="text-xl font-semibold text-fg" data-testid="push-skipped">
            {{ result.skipped }}
          </dd>
        </div>
      </dl>
      <p v-if="result.candidatesCreated" class="text-fg" data-testid="push-created">
        {{ t('leads.events.exam.candidatesCreated', { n: result.candidatesCreated }) }}
      </p>
      <p v-if="result.total !== null" class="text-[13px] text-fg-muted">
        {{ t('leads.events.exam.total', { n: result.total }) }}
      </p>
      <section v-if="result.skippedLeads.length" data-testid="push-skipped-leads">
        <h3 class="mb-1 text-[13px] font-semibold text-fg">
          {{ t('leads.events.exam.skippedLeads') }}
        </h3>
        <ul class="space-y-0.5 text-[13px] text-fg-muted">
          <li v-for="x in result.skippedLeads" :key="x.leadId">
            <b class="text-fg">{{ x.childFullName }}</b> — {{ x.reason }}
          </li>
        </ul>
      </section>
      <section v-if="result.errors.length" data-testid="push-errors">
        <h3 class="mb-1 text-[13px] font-semibold text-danger">
          {{ t('leads.events.exam.errors') }}
        </h3>
        <ul class="space-y-0.5 text-[13px] text-danger">
          <li v-for="x in result.errors" :key="x.leadId">
            <b>{{ x.childFullName }}</b> — {{ x.message }}
          </li>
        </ul>
      </section>
    </div>
    <template #footer>
      <BaseButton @click="emit('close')">{{ t('common.close') }}</BaseButton>
    </template>
  </BaseModal>
</template>
