<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import Icon from '@/components/Icon.vue'
import { dismissBanner, useInstall } from '@/lib/install'

const { t } = useI18n()
const { bannerVisible } = useInstall()
</script>

<template>
  <div
    v-if="bannerVisible"
    class="flex items-center rounded-2xl border border-line bg-brand-soft text-brand"
    data-testid="install-banner"
  >
    <RouterLink
      to="/install"
      class="flex min-h-12 flex-1 items-center gap-3 py-2 pl-4 font-semibold"
    >
      <Icon name="download" />
      <span class="flex-1">{{ t('install.bannerText') }}</span>
    </RouterLink>
    <button
      type="button"
      class="flex h-12 w-12 shrink-0 items-center justify-center"
      :aria-label="t('install.bannerClose')"
      data-testid="install-banner-close"
      @click="dismissBanner()"
    >
      <Icon name="close" />
    </button>
  </div>
</template>
