<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { setLocale } from '@/i18n'
import { LOCALES, type Locale } from '@/lib/prefs'

const { t, locale } = useI18n()
const LABELS: Record<Locale, string> = { 'uz-Latn': 'Lotin', 'uz-Cyrl': 'Кирилл', ru: 'Рус' }
</script>

<template>
  <div role="group" :aria-label="t('profile.language')" class="flex gap-2">
    <button
      v-for="l in LOCALES"
      :key="l"
      type="button"
      class="chip flex-1 justify-center"
      :class="{ 'chip-on': locale === l }"
      :aria-pressed="locale === l"
      @click="setLocale(l)"
    >
      {{ LABELS[l] }}
    </button>
  </div>
</template>
