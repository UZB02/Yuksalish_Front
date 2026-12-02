<script setup lang="ts">
import { BadgeCheck } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import BaseBadge from '@/components/ui/BaseBadge.vue'

const { t } = useI18n()
</script>

<template>
  <BaseBadge tone="success" data-testid="phone-verified">
    <BadgeCheck class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
    {{ t('parents.phoneVerified') }}
  </BaseBadge>
</template>
