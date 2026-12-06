<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRouter } from 'vue-router'
import Icon from '@/components/Icon.vue'
import LangSwitch from '@/components/LangSwitch.vue'
import PhoneInput from '@/components/PhoneInput.vue'
import { errKey } from '@/lib/errors'
import { toApiPhone } from '@/lib/phone'
import { formatCode, validateActivate } from '@/lib/validate'
import { activate } from '@/stores/session'

const { t } = useI18n()
const router = useRouter()
const form = reactive({
  phone: '',
  code: '',
  fullName: '',
  relation: '',
  password: '',
  terms: false,
})
const errors = ref<Record<string, string>>({})
const serverError = ref('')
const busy = ref(false)
const showPw = ref(false)
const relations = [
  { v: 'father', k: 'rel.father' },
  { v: 'mother', k: 'rel.mother' },
  { v: 'guardian', k: 'rel.guardian' },
]

function onCode(e: Event) {
  const el = e.target as HTMLInputElement
  form.code = formatCode(el.value)
  el.value = form.code
}

async function submit() {
  serverError.value = ''
  errors.value = validateActivate(form)
  if (Object.keys(errors.value).length) return
  busy.value = true
  try {
    await activate({
      phone: toApiPhone(form.phone),
      code: form.code,
      password: form.password,
      fullName: form.fullName.trim(),
      relation: form.relation,
      termsAccepted: true,
    })
    await router.replace('/')
  } catch (e) {
    serverError.value = errKey(e, 'activate')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-4 py-6">
    <div class="flex items-center gap-3">
      <RouterLink
        to="/login"
        class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line bg-surface"
        :aria-label="t('common.back')"
        ><Icon name="back" class="!h-5 !w-5"
      /></RouterLink>
      <div class="min-w-0">
        <p class="text-sm text-fg-soft">{{ t('app.name') }}</p>
        <h1 class="text-2xl font-bold leading-tight">{{ t('activate.title') }}</h1>
      </div>
    </div>
    <p class="text-fg-soft">{{ t('activate.subtitle') }}</p>

    <form class="card space-y-4" novalidate @submit.prevent="submit">
      <div>
        <label class="label" for="code">{{ t('activate.code') }}</label>
        <input
          id="code"
          :value="form.code"
          class="input font-mono tracking-widest"
          :class="{ 'border-bad': errors.code }"
          placeholder="XXXX-XXXX"
          autocapitalize="characters"
          autocomplete="one-time-code"
          maxlength="9"
          :aria-invalid="!!errors.code"
          @input="onCode"
        />
        <p v-if="errors.code" class="mt-1 text-sm text-bad" role="alert">{{ t(errors.code) }}</p>
      </div>
      <div>
        <label class="label" for="phone">{{ t('login.phone') }}</label>
        <PhoneInput id="phone" v-model="form.phone" :invalid="!!errors.phone" />
        <p v-if="errors.phone" class="mt-1 text-sm text-bad" role="alert">{{ t(errors.phone) }}</p>
      </div>
      <div>
        <label class="label" for="fullName">{{ t('activate.fullName') }}</label>
        <input
          id="fullName"
          v-model="form.fullName"
          autocomplete="name"
          class="input"
          :class="{ 'border-bad': errors.fullName }"
          :aria-invalid="!!errors.fullName"
        />
        <p v-if="errors.fullName" class="mt-1 text-sm text-bad" role="alert">
          {{ t(errors.fullName) }}
        </p>
      </div>
      <fieldset>
        <legend class="label">{{ t('activate.who') }}</legend>
        <div class="flex gap-2">
          <label
            v-for="r in relations"
            :key="r.v"
            class="chip flex-1 cursor-pointer justify-center"
            :class="{ 'chip-on': form.relation === r.v }"
          >
            <input
              v-model="form.relation"
              type="radio"
              name="relation"
              :value="r.v"
              class="sr-only"
            />
            {{ t(r.k) }}
          </label>
        </div>
        <p v-if="errors.relation" class="mt-1 text-sm text-bad" role="alert">
          {{ t(errors.relation) }}
        </p>
      </fieldset>
      <div>
        <label class="label" for="password">{{ t('activate.password') }}</label>
        <div class="flex gap-2">
          <input
            id="password"
            v-model="form.password"
            :type="showPw ? 'text' : 'password'"
            autocomplete="new-password"
            class="input"
            :class="{ 'border-bad': errors.password }"
            :aria-invalid="!!errors.password"
          />
          <button type="button" class="chip" :aria-pressed="showPw" @click="showPw = !showPw">
            {{ showPw ? t('common.hide') : t('common.show') }}
          </button>
        </div>
        <p class="mt-1 text-xs text-fg-soft">{{ t('val.password') }}</p>
        <p v-if="errors.password" class="mt-1 text-sm text-bad" role="alert">
          {{ t(errors.password) }}
        </p>
      </div>
      <div>
        <label class="flex min-h-11 items-start gap-3">
          <input
            v-model="form.terms"
            type="checkbox"
            class="mt-1 h-5 w-5 accent-[rgb(var(--brand))]"
            :aria-invalid="!!errors.terms"
          />
          <span class="text-sm">
            {{ t('activate.agree') }}
            <RouterLink to="/terms" class="font-semibold text-brand underline">{{
              t('activate.termsLink')
            }}</RouterLink>
          </span>
        </label>
        <p v-if="errors.terms" class="mt-1 text-sm text-bad" role="alert">{{ t(errors.terms) }}</p>
      </div>
      <p v-if="serverError" class="err" role="alert">{{ t(serverError) }}</p>
      <button type="submit" class="btn-primary w-full" :disabled="busy">
        {{ busy ? t('common.loading') : t('activate.submit') }}
      </button>
    </form>

    <RouterLink to="/login" class="block min-h-11 py-2 text-center font-semibold text-brand">{{
      t('activate.haveAccount')
    }}</RouterLink>
    <LangSwitch />
  </div>
</template>
