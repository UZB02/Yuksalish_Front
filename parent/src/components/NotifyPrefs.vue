<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { errKey } from '@/lib/errors'
import { api } from '@/lib/http'
import type { NotifyPrefs } from '@/lib/types'

const { t } = useI18n()
const prefs = ref<NotifyPrefs | null>(null)
const loading = ref(true)
const loadError = ref('')
const saveError = ref('')

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    prefs.value = await api<NotifyPrefs>('/parent/notify-prefs')
  } catch (e) {
    loadError.value = errKey(e)
  } finally {
    loading.value = false
  }
}
onMounted(load)

const linked = computed(() => prefs.value?.telegramLinked === true)
const showSchool = computed(
  () => new Set((prefs.value?.children ?? []).map((c) => c.schoolName)).size > 1,
)

/** Optimistik: darhol almashtiradi, xatoda eski holatga qaytaradi */
async function patch(apply: (p: NotifyPrefs, v: boolean) => void, value: boolean, body: object) {
  const p = prefs.value
  if (!p) return
  saveError.value = ''
  apply(p, value)
  try {
    prefs.value = await api<NotifyPrefs>('/parent/notify-prefs', { method: 'PATCH', body })
  } catch (e) {
    apply(p, !value)
    saveError.value = errKey(e)
  }
}

const toggleAll = () =>
  patch((p, v) => (p.attendance = v), !prefs.value!.attendance, {
    attendance: !prefs.value!.attendance,
  })
function toggleChild(linkId: string) {
  const c = prefs.value?.children.find((x) => x.linkId === linkId)
  if (!c) return
  const next = !c.attendance
  return patch(
    (p, v) => {
      const k = p.children.find((x) => x.linkId === linkId)
      if (k) k.attendance = v
    },
    next,
    { children: [{ linkId, attendance: next }] },
  )
}
</script>

<template>
  <section class="card space-y-3" data-testid="notify-prefs">
    <h2 class="font-bold">{{ t('notify.title') }}</h2>

    <div v-if="loading" class="h-14 animate-pulse rounded-xl bg-muted" role="status" />
    <div v-else-if="loadError" class="space-y-2" role="alert">
      <p class="err">{{ t(loadError) }}</p>
      <button type="button" class="btn-ghost w-full" @click="load">{{ t('common.retry') }}</button>
    </div>
    <template v-else-if="prefs">
      <div
        v-if="!linked"
        class="rounded-xl bg-warn/15 px-3 py-2 text-sm text-fg"
        role="status"
        data-testid="notify-unlinked"
      >
        <p class="font-semibold">{{ t('notify.unlinkedTitle') }}</p>
        <p class="text-fg-soft">{{ t('profile.telegramHelp') }}</p>
      </div>

      <div class="flex min-h-11 items-center gap-3">
        <div class="min-w-0 flex-1">
          <p id="notify-att-label" class="font-semibold">{{ t('notify.attendance') }}</p>
          <p class="text-xs text-fg-soft">{{ t('notify.attendanceHelp') }}</p>
        </div>
        <button
          type="button"
          role="switch"
          class="notify-switch"
          :aria-checked="prefs.attendance"
          aria-labelledby="notify-att-label"
          :disabled="!linked"
          data-testid="notify-all"
          @click="toggleAll"
        >
          <span class="notify-knob" />
        </button>
      </div>

      <ul
        v-if="prefs.children.length"
        class="divide-y divide-line"
        :aria-label="t('notify.children')"
      >
        <li
          v-for="c in prefs.children"
          :key="c.linkId"
          class="flex min-h-11 items-center gap-3 py-1.5"
        >
          <div class="min-w-0 flex-1">
            <p :id="`notify-${c.linkId}`" class="truncate font-medium">{{ c.fullName }}</p>
            <p class="truncate text-xs text-fg-soft">
              {{ c.className }}<template v-if="showSchool"> · {{ c.schoolName }}</template>
            </p>
          </div>
          <button
            type="button"
            role="switch"
            class="notify-switch"
            :aria-checked="c.attendance"
            :aria-labelledby="`notify-${c.linkId}`"
            :disabled="!linked || !prefs.attendance"
            :data-testid="`notify-child-${c.linkId}`"
            @click="toggleChild(c.linkId)"
          >
            <span class="notify-knob" />
          </button>
        </li>
      </ul>

      <p v-if="saveError" class="err" role="alert" data-testid="notify-error">{{ t(saveError) }}</p>
    </template>
  </section>
</template>

<style scoped>
.notify-switch {
  position: relative;
  flex-shrink: 0;
  width: 3.25rem;
  min-height: 2.75rem;
  display: inline-flex;
  align-items: center;
  background: transparent;
}
.notify-switch::before {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  height: 1.75rem;
  border-radius: 9999px;
  background: rgb(var(--line));
  transition: background-color 0.15s;
}
.notify-switch[aria-checked='true']::before {
  background: rgb(var(--brand));
}
.notify-knob {
  position: relative;
  left: 0.2rem;
  height: 1.35rem;
  width: 1.35rem;
  border-radius: 9999px;
  background: rgb(var(--surface));
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.3);
  transition: transform 0.15s;
}
.notify-switch[aria-checked='true'] .notify-knob {
  transform: translateX(1.5rem);
}
.notify-switch:disabled {
  opacity: 0.5;
}
.notify-switch:focus-visible {
  outline: 2px solid rgb(var(--brand));
  outline-offset: 2px;
}
@media (prefers-reduced-motion: reduce) {
  .notify-switch::before,
  .notify-knob {
    transition: none;
  }
}
</style>
