<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRouter } from 'vue-router'
import Icon from '@/components/Icon.vue'
import LangSwitch from '@/components/LangSwitch.vue'
import { errKey } from '@/lib/errors'
import { api } from '@/lib/http'
import { showPhone } from '@/lib/phone'
import { setTheme, themePref, type ThemePref } from '@/lib/prefs'
import { isPasswordValid } from '@/lib/validate'
import { logout, session } from '@/stores/session'

const { t } = useI18n()
const router = useRouter()
const themes: ThemePref[] = ['auto', 'light', 'dark']
const form = reactive({ current: '', next: '' })
const pwOpen = ref(false)
const pwError = ref('')
const pwDone = ref(false)
const busy = ref(false)

async function changePassword() {
  pwError.value = ''
  pwDone.value = false
  if (!form.current) return void (pwError.value = 'val.required')
  if (!isPasswordValid(form.next)) return void (pwError.value = 'val.password')
  busy.value = true
  try {
    await api('/parent-auth/password', {
      method: 'PATCH',
      body: { currentPassword: form.current, newPassword: form.next },
    })
    pwDone.value = true
    form.current = ''
    form.next = ''
  } catch (e) {
    pwError.value = errKey(e, 'password')
  } finally {
    busy.value = false
  }
}

async function exit() {
  await logout()
  await router.replace('/login')
}
</script>

<template>
  <div class="space-y-4">
    <div v-if="session.parent" class="card">
      <p class="text-lg font-bold">{{ session.parent.fullName }}</p>
      <p class="text-fg-soft">{{ showPhone(session.parent.phone) }}</p>
    </div>

    <section class="card space-y-1" data-testid="profile-telegram">
      <h2 class="font-bold">{{ t('profile.telegram') }}</h2>
      <p class="text-sm text-fg-soft">{{ t('profile.telegramHelp') }}</p>
    </section>

    <section class="card space-y-2">
      <h2 class="font-bold">{{ t('profile.language') }}</h2>
      <LangSwitch />
    </section>

    <section class="card space-y-2">
      <h2 class="font-bold">{{ t('profile.theme') }}</h2>
      <div role="group" :aria-label="t('profile.theme')" class="flex gap-2">
        <button
          v-for="m in themes"
          :key="m"
          type="button"
          class="chip flex-1 justify-center"
          :class="{ 'chip-on': themePref === m }"
          :aria-pressed="themePref === m"
          @click="setTheme(m)"
        >
          {{ t(`profile.theme_${m}`) }}
        </button>
      </div>
    </section>

    <section class="card">
      <button
        type="button"
        class="flex min-h-11 w-full items-center justify-between font-bold"
        :aria-expanded="pwOpen"
        @click="pwOpen = !pwOpen"
      >
        {{ t('profile.changePassword') }}<Icon name="down" :class="{ 'rotate-180': pwOpen }" />
      </button>
      <form v-if="pwOpen" class="mt-3 space-y-3" novalidate @submit.prevent="changePassword">
        <div>
          <label class="label" for="cur">{{ t('profile.currentPassword') }}</label>
          <input
            id="cur"
            v-model="form.current"
            type="password"
            autocomplete="current-password"
            class="input"
          />
        </div>
        <div>
          <label class="label" for="new">{{ t('profile.newPassword') }}</label>
          <input
            id="new"
            v-model="form.next"
            type="password"
            autocomplete="new-password"
            class="input"
          />
          <p class="mt-1 text-xs text-fg-soft">{{ t('val.password') }}</p>
        </div>
        <p v-if="pwError" class="err" role="alert">{{ t(pwError) }}</p>
        <p v-if="pwDone" class="rounded-xl bg-ok/15 px-3 py-2 text-sm text-ok" role="status">
          {{ t('profile.passwordChanged') }}
        </p>
        <button type="submit" class="btn-primary w-full" :disabled="busy">
          {{ t('common.save') }}
        </button>
      </form>
    </section>

    <RouterLink to="/terms" class="card row min-h-14 font-semibold"
      ><span class="flex-1">{{ t('terms.title') }}</span
      ><Icon name="chevron" class="text-fg-soft"
    /></RouterLink>

    <button type="button" class="btn-ghost w-full text-bad" @click="exit">
      <Icon name="logout" />{{ t('profile.logout') }}
    </button>
  </div>
</template>
