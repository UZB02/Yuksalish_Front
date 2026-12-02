<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import Icon from '@/components/Icon.vue'
import LangSwitch from '@/components/LangSwitch.vue'
import { copyText, useInstall, type PromptResult } from '@/lib/install'

const { t } = useI18n()
const { env, kind, install } = useInstall()
const logo = '/pwa-192x192.png'
const benefits = [
  { icon: 'sms', key: 'install.b1' },
  { icon: 'star', key: 'install.b2' },
  { icon: 'calendar', key: 'install.b3' },
]
const result = ref<PromptResult | ''>('')
const copied = ref<'' | 'ok' | 'fail'>('')
const link = computed(() => `${window.location.origin}/install`)
// Ilova ichidagi brauzerdan chiqish: iOS da Safari, Android da Chrome
const otherBrowser = computed(() => (env.value.os === 'ios' ? 'Safari' : 'Chrome'))

async function onInstall() {
  result.value = await install()
}
async function onCopy() {
  copied.value = (await copyText(link.value)) ? 'ok' : 'fail'
}
function selectAll(e: Event) {
  ;(e.target as HTMLInputElement).select()
}
</script>

<template>
  <div class="mx-auto flex min-h-dvh max-w-md flex-col gap-6 px-5 py-8" data-testid="install-page">
    <div class="text-center">
      <img :src="logo" alt="" class="mx-auto mb-3 h-24 w-24 rounded-3xl shadow-lg" />
      <h1 class="text-2xl font-bold">{{ t('app.name') }}</h1>
      <p class="text-fg-soft">{{ t('install.forParents') }}</p>
    </div>

    <ul class="card space-y-3">
      <li v-for="b in benefits" :key="b.key" class="flex items-center gap-3">
        <span
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand"
          ><Icon :name="b.icon"
        /></span>
        <span class="font-medium">{{ t(b.key) }}</span>
      </li>
    </ul>

    <!-- O'rnatilgan -->
    <section v-if="kind === 'installed'" class="space-y-3 text-center" data-testid="install-done">
      <p class="flex items-center justify-center gap-2 text-lg font-bold text-ok" role="status">
        <Icon name="check" />{{ t('install.installed') }}
      </p>
      <p class="text-fg-soft">{{ t('install.installedHint') }}</p>
      <RouterLink to="/" class="btn-primary w-full" data-testid="install-open">{{
        t('install.open')
      }}</RouterLink>
    </section>

    <!-- Bir bosishda o'rnatish (Android/kompyuter) -->
    <section v-else-if="kind === 'prompt'" class="space-y-3">
      <button type="button" class="btn-primary w-full" data-testid="install-btn" @click="onInstall">
        <Icon name="download" />{{ t('install.button') }}
      </button>
      <p v-if="result" class="text-center text-sm text-fg-soft" role="status">
        {{ t(`install.${result}`) }}
      </p>
    </section>

    <!-- iPhone/iPad Safari: qo'lda -->
    <section v-else-if="kind === 'ios-safari'" class="space-y-3" data-testid="install-ios">
      <h2 class="font-bold">{{ t('install.iosTitle') }}</h2>
      <ol class="card space-y-4" :aria-label="t('install.stepsLabel')">
        <li class="flex items-center gap-3">
          <span class="step-n">1</span>
          <span class="flex-1">{{ t('install.ios1') }}</span>
          <span class="step-ic"><Icon name="share" /></span>
        </li>
        <li class="flex items-center gap-3">
          <span class="step-n">2</span>
          <span class="flex-1">{{ t('install.ios2') }}</span>
          <span class="step-ic"><Icon name="addSquare" /></span>
        </li>
        <li class="flex items-center gap-3">
          <span class="step-n">3</span>
          <span class="flex-1">{{ t('install.ios3') }}</span>
          <span class="step-ic"><Icon name="check" /></span>
        </li>
      </ol>
    </section>

    <!-- Boshqa brauzer / ilova ichidagi brauzer: asosiy brauzerda ochish -->
    <section
      v-else-if="kind === 'ios-other' || kind === 'inapp'"
      class="space-y-3"
      data-testid="install-open-other"
    >
      <h2 class="font-bold">{{ t('install.openIn', { browser: otherBrowser }) }}</h2>
      <p class="text-fg-soft">
        {{
          t(env.os === 'ios' ? 'install.openInIos' : 'install.openInAndroid', {
            browser: otherBrowser,
          })
        }}
      </p>
      <input
        :value="link"
        readonly
        dir="ltr"
        class="input text-sm"
        :aria-label="t('install.linkLabel')"
        @focus="selectAll"
      />
      <button type="button" class="btn-primary w-full" data-testid="install-copy" @click="onCopy">
        {{ t('install.copy') }}
      </button>
      <p v-if="copied === 'ok'" class="text-center text-sm text-ok" role="status">
        {{ t('install.copied') }}
      </p>
      <p v-if="copied === 'fail'" class="err" role="alert">{{ t('install.copyFail') }}</p>
    </section>

    <!-- Android, prompt kelmagan: brauzer menyusi -->
    <section v-else-if="kind === 'android-manual'" class="space-y-3" data-testid="install-android">
      <h2 class="font-bold">{{ t('install.androidTitle') }}</h2>
      <ol class="card space-y-4" :aria-label="t('install.stepsLabel')">
        <li class="flex items-center gap-3">
          <span class="step-n">1</span>
          <span class="flex-1">{{ t('install.android1') }}</span>
          <span class="step-ic"><Icon name="dots" /></span>
        </li>
        <li class="flex items-center gap-3">
          <span class="step-n">2</span>
          <span class="flex-1">{{ t('install.android2') }}</span>
          <span class="step-ic"><Icon name="download" /></span>
        </li>
        <li class="flex items-center gap-3">
          <span class="step-n">3</span>
          <span class="flex-1">{{ t('install.android3') }}</span>
          <span class="step-ic"><Icon name="check" /></span>
        </li>
      </ol>
    </section>

    <!-- Kompyuter, prompt kelmagan -->
    <section v-else class="space-y-2" data-testid="install-desktop">
      <h2 class="font-bold">{{ t('install.desktopTitle') }}</h2>
      <p class="card text-fg-soft">{{ t('install.desktopText', { browser: 'Chrome / Edge' }) }}</p>
    </section>

    <div class="mt-auto space-y-3 text-center">
      <RouterLink
        to="/"
        class="block min-h-11 py-2 font-semibold text-brand"
        data-testid="install-continue"
        >{{ t('install.continue') }}</RouterLink
      >
      <LangSwitch />
    </div>
  </div>
</template>
