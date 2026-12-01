<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { formatDate } from '@/utils/format'
import { PARENT_PORTAL_HOST } from '@/utils/parents'

export interface InviteCard {
  fullName: string
  className: string
  code: string
  expiresAt: string
}

defineProps<{ cards: InviteCard[]; schoolName: string; title?: string }>()
const { t } = useI18n()
</script>

<template>
  <!-- Faqat chop etishda ko'rinadi (tailwind.css: .invite-print-root). Oq fon, qora matn: tungi mavzuda ham -->
  <Teleport to="body">
    <div v-if="cards.length" class="invite-print-root" data-testid="invite-print-sheet">
      <h2 class="invite-print-title">{{ title }}</h2>
      <div class="invite-print-grid">
        <article
          v-for="(c, i) in cards"
          :key="`${c.code}-${i}`"
          class="invite-card"
          data-testid="invite-card"
        >
          <p class="invite-card-school">{{ schoolName }}</p>
          <p class="invite-card-heading">{{ t('parents.card.heading') }}</p>
          <p class="invite-card-student">{{ c.fullName }}</p>
          <p class="invite-card-class">{{ t('parents.card.class') }}: {{ c.className }}</p>
          <p class="invite-card-label">{{ t('parents.card.code') }}</p>
          <p class="invite-card-code">{{ c.code }}</p>
          <p class="invite-card-site">{{ t('parents.card.portal') }}: {{ PARENT_PORTAL_HOST }}</p>
          <p class="invite-card-note">{{ t('parents.card.howTo') }}</p>
          <p class="invite-card-note">
            {{ t('parents.card.expires', { date: formatDate(c.expiresAt) }) }}
          </p>
        </article>
      </div>
    </div>
  </Teleport>
</template>
