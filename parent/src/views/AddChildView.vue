<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import PageHead from '@/components/PageHead.vue'
import { errKey } from '@/lib/errors'
import { api } from '@/lib/http'
import { formatCode, isCodeComplete } from '@/lib/validate'
import { loadChildren } from '@/stores/children'
import { session } from '@/stores/session'

const { t } = useI18n()
const router = useRouter()
const form = reactive({ code: '', relation: '' })
const error = ref('')
const busy = ref(false)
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
  error.value = ''
  if (!isCodeComplete(form.code)) return void (error.value = 'val.code')
  if (!form.relation) return void (error.value = 'val.relation')
  busy.value = true
  try {
    const r = await api<{ linkId: string }>('/parent/children/claim', {
      method: 'POST',
      body: { code: form.code, relation: form.relation },
    })
    await loadChildren(r.linkId)
    await router.replace('/')
  } catch (e) {
    error.value = errKey(e, 'claim')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="space-y-4">
    <PageHead :title="t('menu.addChild')" :sub="session.parent?.fullName ?? ''" back />
    <p class="text-fg-soft">{{ t('addChild.hint') }}</p>
    <form class="card space-y-4" novalidate @submit.prevent="submit">
      <div>
        <label class="label" for="code">{{ t('activate.code') }}</label>
        <input
          id="code"
          :value="form.code"
          class="input font-mono tracking-widest"
          placeholder="XXXX-XXXX"
          autocapitalize="characters"
          maxlength="9"
          @input="onCode"
        />
      </div>
      <fieldset>
        <legend class="label">{{ t('addChild.who') }}</legend>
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
      </fieldset>
      <p v-if="error" class="err" role="alert">{{ t(error) }}</p>
      <button type="submit" class="btn-primary w-full" :disabled="busy">
        {{ busy ? t('common.loading') : t('addChild.submit') }}
      </button>
    </form>
  </div>
</template>
