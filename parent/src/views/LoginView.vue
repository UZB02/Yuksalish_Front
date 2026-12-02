<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import InstallBanner from '@/components/InstallBanner.vue'
import LangSwitch from '@/components/LangSwitch.vue'
import PhoneInput from '@/components/PhoneInput.vue'
import { errKey } from '@/lib/errors'
import { toApiPhone } from '@/lib/phone'
import { validateLogin } from '@/lib/validate'
import { login, loginWithToken } from '@/stores/session'

const { t } = useI18n()
const router = useRouter()
const route = useRoute()
const logo = '/pwa-192x192.png'
const form = reactive({ phone: '', password: '' })
const errors = ref<Record<string, string>>({})
const serverError = ref('')
const busy = ref(false)
const forgot = ref(false)
const tokenBusy = ref(false)
// Bot buyrug'i har doim lotinda (kirillga o'girilmaydi)
const BOT_CMD = '/kirish'

/** `/login?t=<token>` (Telegram `/kirish`): token URL dan darhol olib tashlanadi, bir marta yuboriladi */
onMounted(async () => {
  const raw = route.query.t
  const token = Array.isArray(raw) ? raw[0] : raw
  if (!token) return
  const url = new URL(window.location.href)
  url.searchParams.delete('t')
  window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
  tokenBusy.value = true
  try {
    await loginWithToken(token)
    await router.replace('/')
  } catch (e) {
    serverError.value = errKey(e, 'token')
  } finally {
    tokenBusy.value = false
  }
})

async function submit() {
  serverError.value = ''
  errors.value = validateLogin(form)
  if (Object.keys(errors.value).length) return
  busy.value = true
  try {
    await login(toApiPhone(form.phone), form.password)
    await router.replace('/')
  } catch (e) {
    serverError.value = errKey(e, 'login')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-5 py-8">
    <InstallBanner />

    <div class="text-center">
      <img :src="logo" alt="" class="mx-auto mb-3 h-16 w-16 rounded-2xl" />
      <h1 class="text-2xl font-bold">{{ t('app.name') }}</h1>
      <p class="text-fg-soft">{{ t('login.subtitle') }}</p>
    </div>

    <form class="space-y-4" novalidate @submit.prevent="submit">
      <div>
        <label class="label" for="phone">{{ t('login.phone') }}</label>
        <PhoneInput id="phone" v-model="form.phone" :invalid="!!errors.phone" />
        <p v-if="errors.phone" class="mt-1 text-sm text-bad" role="alert">{{ t(errors.phone) }}</p>
      </div>
      <div>
        <label class="label" for="password">{{ t('login.password') }}</label>
        <input
          id="password"
          v-model="form.password"
          type="password"
          autocomplete="current-password"
          class="input"
          :class="{ 'border-bad': errors.password }"
          :aria-invalid="!!errors.password"
        />
        <p v-if="errors.password" class="mt-1 text-sm text-bad" role="alert">
          {{ t(errors.password) }}
        </p>
      </div>
      <p v-if="tokenBusy" class="text-center text-fg-soft" role="status" data-testid="token-busy">
        {{ t('common.loading') }}
      </p>
      <p v-if="serverError" class="err" role="alert">{{ t(serverError, { cmd: BOT_CMD }) }}</p>
      <button type="submit" class="btn-primary w-full" :disabled="busy || tokenBusy">
        {{ busy ? t('common.loading') : t('login.submit') }}
      </button>
    </form>

    <div class="space-y-3 text-center">
      <RouterLink to="/activate" class="block min-h-11 py-2 font-semibold text-brand">{{
        t('login.withCode')
      }}</RouterLink>
      <button
        type="button"
        class="min-h-11 text-sm text-fg-soft underline"
        :aria-expanded="forgot"
        @click="forgot = !forgot"
      >
        {{ t('login.forgot') }}
      </button>
      <p v-if="forgot" class="card text-sm text-fg-soft" role="status">
        {{ t('login.forgotHelp', { cmd: BOT_CMD }) }}
      </p>
    </div>

    <LangSwitch />
  </div>
</template>
