<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRouter } from 'vue-router'
import Avatar from '@/components/Avatar.vue'
import NotifyPrefs from '@/components/NotifyPrefs.vue'
import Icon from '@/components/Icon.vue'
import LangSwitch from '@/components/LangSwitch.vue'
import PageHead from '@/components/PageHead.vue'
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
    <PageHead :title="t('profile.title')" :sub="session.parent?.fullName ?? ''" back />

    <section v-if="session.parent" class="hero flex items-center gap-3">
      <Avatar :name="session.parent.fullName" :size="52" />
      <div class="min-w-0">
        <p class="truncate text-lg font-bold">{{ session.parent.fullName }}</p>
        <p class="hero-sub text-sm">{{ showPhone(session.parent.phone) }}</p>
      </div>
    </section>

    <section class="card space-y-2">
      <h2 class="text-sm text-fg-soft">{{ t('profile.language') }}</h2>
      <LangSwitch />
    </section>

    <section class="card space-y-2">
      <h2 class="text-sm text-fg-soft">{{ t('profile.theme') }}</h2>
      <div role="group" :aria-label="t('profile.theme')" class="seg">
        <button
          v-for="m in themes"
          :key="m"
          type="button"
          class="seg-btn"
          :class="{ 'seg-on': themePref === m }"
          :aria-pressed="themePref === m"
          @click="setTheme(m)"
        >
          {{ t(`profile.theme_${m}`) }}
        </button>
      </div>
    </section>

    <NotifyPrefs />

    <section class="card divide-y divide-line py-1">
      <div>
        <button
          type="button"
          class="flex min-h-12 w-full items-center justify-between font-semibold"
          :aria-expanded="pwOpen"
          @click="pwOpen = !pwOpen"
        >
          {{ t('profile.changePassword')
          }}<Icon name="down" class="text-fg-soft" :class="{ 'rotate-180': pwOpen }" />
        </button>
        <form v-if="pwOpen" class="space-y-3 pb-3" novalidate @submit.prevent="changePassword">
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
      </div>
      <RouterLink to="/terms" class="flex min-h-12 items-center justify-between font-semibold"
        ><span>{{ t('terms.title') }}</span
        ><Icon name="chevron" class="text-fg-soft"
      /></RouterLink>
      <button
        type="button"
        class="flex min-h-12 w-full items-center justify-between font-semibold text-bad"
        @click="exit"
      >
        {{ t('profile.logout') }}<Icon name="logout" />
      </button>
    </section>
  </div>
</template>
