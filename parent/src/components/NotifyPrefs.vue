<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { errKey } from '@/lib/errors'
import { api } from '@/lib/http'
import { NOTIFY_KINDS, type NotifyKind, type NotifyPrefs } from '@/lib/types'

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

/** Eski server `finance` ni qaytarmasa (boolean emas) bu tur ko'rsatilmaydi */
const kinds = computed(() =>
  NOTIFY_KINDS.filter(
    (k) =>
      prefs.value?.available?.[k] !== false &&
      ((k !== 'finance' &&
        k !== 'announcements' &&
        k !== 'weekly' &&
        k !== 'events' &&
        k !== 'surveys' &&
        k !== 'homework') ||
        typeof prefs.value?.[k] === 'boolean'),
  ),
)
const childKinds = (c: NotifyPrefs['children'][number]) =>
  kinds.value.filter((k) => c.available?.[k] !== false)
const visibleChildren = computed(() =>
  (prefs.value?.children ?? []).filter((c) => childKinds(c).length > 0),
)

function toggleAll(kind: NotifyKind) {
  const next = !prefs.value![kind]
  return patch((p, v) => (p[kind] = v), next, { [kind]: next })
}
function toggleChild(linkId: string, kind: NotifyKind) {
  const c = prefs.value?.children.find((x) => x.linkId === linkId)
  if (!c) return
  const next = !c[kind]
  return patch(
    (p, v) => {
      const k = p.children.find((x) => x.linkId === linkId)
      if (k) k[kind] = v
    },
    next,
    { children: [{ linkId, [kind]: next }] },
  )
}
</script>

<template>
  <section class="card space-y-3" data-testid="notify-prefs">
    <div>
      <p class="text-sm text-fg-soft">{{ t('profile.telegram') }}</p>
      <div class="flex items-center justify-between gap-2">
        <h2 class="font-bold">
          {{ prefs && linked ? t('notify.botLinked') : t('notify.title') }}
        </h2>
        <span
          v-if="prefs && linked"
          class="rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand"
          >{{ t('notify.active') }}</span
        >
      </div>
    </div>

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

      <ul class="divide-y divide-line" :aria-label="t('notify.title')">
        <li v-for="k in kinds" :key="k" class="flex min-h-11 items-center gap-3 py-1.5">
          <div class="min-w-0 flex-1">
            <p :id="`notify-all-label-${k}`" class="font-semibold">{{ t(`notify.${k}`) }}</p>
            <p class="text-xs text-fg-soft">{{ t(`notify.${k}Help`) }}</p>
            <p
              v-if="k === 'finance'"
              class="text-xs text-fg-soft"
              data-testid="notify-finance-note"
            >
              {{ t('notify.financeNote') }}
            </p>
            <p
              v-if="k === 'announcements'"
              class="text-xs text-fg-soft"
              data-testid="notify-announcements-note"
            >
              {{ t('notify.announcementsNote') }}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            class="notify-switch"
            :aria-checked="prefs[k]"
            :aria-labelledby="`notify-all-label-${k}`"
            :disabled="!linked"
            :data-testid="`notify-all-${k}`"
            @click="toggleAll(k)"
          >
            <span class="notify-knob" />
          </button>
        </li>
      </ul>

      <div v-if="visibleChildren.length" class="space-y-2">
        <h3 class="text-sm font-semibold text-fg-soft">{{ t('notify.children') }}</h3>
        <ul class="space-y-2">
          <li
            v-for="c in visibleChildren"
            :key="c.linkId"
            class="rounded-xl border border-line px-3 py-1.5"
            :data-testid="`notify-child-${c.linkId}`"
          >
            <p :id="`notify-${c.linkId}`" class="truncate pt-1 font-medium">{{ c.fullName }}</p>
            <p class="truncate text-xs text-fg-soft">
              {{ c.className }}<template v-if="showSchool"> · {{ c.schoolName }}</template>
            </p>
            <ul class="divide-y divide-line" :aria-labelledby="`notify-${c.linkId}`">
              <li
                v-for="k in childKinds(c)"
                :key="k"
                class="flex min-h-11 items-center gap-3 py-0.5"
              >
                <span :id="`notify-${c.linkId}-${k}`" class="min-w-0 flex-1 text-sm">
                  {{ t(`notify.${k}Short`) }}
                </span>
                <button
                  type="button"
                  role="switch"
                  class="notify-switch"
                  :aria-checked="c[k]"
                  :aria-labelledby="`notify-${c.linkId} notify-${c.linkId}-${k}`"
                  :disabled="!linked || !prefs[k]"
                  :data-testid="`notify-child-${c.linkId}-${k}`"
                  @click="toggleChild(c.linkId, k)"
                >
                  <span class="notify-knob" />
                </button>
              </li>
            </ul>
          </li>
        </ul>
      </div>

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
