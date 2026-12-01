<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import Icon from '@/components/Icon.vue'
import LangSwitch from '@/components/LangSwitch.vue'

const { t } = useI18n()
const router = useRouter()
const N = 8
function back() {
  if (window.history.state?.back) router.back()
  else void router.replace('/login')
}
</script>

<template>
  <div class="mx-auto min-h-dvh max-w-md space-y-4 px-5 py-6">
    <div class="flex items-center gap-2">
      <button
        type="button"
        class="flex h-12 w-12 items-center justify-center rounded-full"
        :aria-label="t('common.back')"
        @click="back"
      >
        <Icon name="back" />
      </button>
      <h1 class="text-xl font-bold">{{ t('terms.title') }}</h1>
    </div>
    <p class="rounded-xl bg-warn/15 px-3 py-2 text-sm font-medium text-warn" role="note">
      {{ t('terms.draft') }}
    </p>
    <LangSwitch />
    <section v-for="i in N" :key="i" class="space-y-1">
      <h2 class="font-bold">{{ i }}. {{ t(`terms.s${i}h`) }}</h2>
      <p class="text-fg-soft">{{ t(`terms.s${i}p`) }}</p>
    </section>
  </div>
</template>
