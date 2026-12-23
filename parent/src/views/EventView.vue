<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import Icon from '@/components/Icon.vue'
import PageHead from '@/components/PageHead.vue'
import StateBox from '@/components/StateBox.vue'
import { fullTime } from '@/lib/announcements'
import { errKey } from '@/lib/errors'
import { closedReason, eventSpan } from '@/lib/events'
import { api, ApiError, isNotFound } from '@/lib/http'
import type { ParentEvent, RsvpAnswer } from '@/lib/types'

const { t } = useI18n()
const route = useRoute()
const id = computed(() => String(route.params.id ?? ''))
const ANSWERS: RsvpAnswer[] = ['yes', 'no']

const ev = ref<ParentEvent | null>(null)
const loading = ref(true)
const notFound = ref(false)
const error = ref(false)
const saving = ref('')
const saveError = ref('')

async function load() {
  loading.value = true
  error.value = false
  notFound.value = false
  saveError.value = ''
  try {
    ev.value = await api<ParentEvent>(`/parent/events/${id.value}`)
  } catch (e) {
    ev.value = null
    if (isNotFound(e)) notFound.value = true
    else error.value = true
  } finally {
    loading.value = false
  }
}
watch(id, load, { immediate: true })

async function answer(linkId: string, value: RsvpAnswer) {
  if (saving.value || !ev.value?.canAnswer) return
  saving.value = linkId
  saveError.value = ''
  try {
    ev.value = await api<ParentEvent>(`/parent/events/${id.value}/rsvp`, {
      method: 'PUT',
      body: { linkId, answer: value },
    })
  } catch (e) {
    if (e instanceof ApiError && e.status === 409) {
      // muddat o'tgan yoki bekor qilingan: yangi holatni olamiz (xato matni qoladi)
      saveError.value = 'events.closedConflict'
      try {
        ev.value = await api<ParentEvent>(`/parent/events/${id.value}`)
      } catch {
        /* eski holat ko'rinib turadi */
      }
    } else saveError.value = errKey(e)
  } finally {
    saving.value = ''
  }
}

const who = computed(() =>
  (ev.value?.children ?? []).map((c) => `${c.fullName}, ${c.className}`).join(' · '),
)
</script>

<template>
  <div class="space-y-4">
    <PageHead :title="t('events.one')" back no-bell />

    <StateBox
      :loading="loading"
      :error="error"
      :empty="notFound"
      :empty-text="t('events.notFound')"
      @retry="load()"
    >
      <article v-if="ev" class="space-y-4">
        <div class="hero space-y-1.5">
          <p class="hero-sub text-sm [overflow-wrap:anywhere]">
            {{ t(`events.kind.${ev.kind}`) }} · {{ who }}
          </p>
          <h2 class="text-2xl font-bold leading-tight [overflow-wrap:anywhere]">{{ ev.title }}</h2>
          <p class="hero-sub text-sm">{{ eventSpan(ev, t) }}</p>
          <p
            v-if="ev.status === 'cancelled'"
            class="inline-block rounded-full bg-surface px-3 py-1 text-xs font-bold text-bad"
          >
            {{ t('events.tag.cancelled') }}
          </p>
        </div>

        <ul v-if="ev.place || (ev.rsvp && ev.rsvpUntil)" class="card space-y-2 text-sm">
          <li v-if="ev.place" class="flex items-start gap-2" data-testid="event-place">
            <Icon name="pin" class="!h-5 !w-5 text-brand" />
            <span class="min-w-0 [overflow-wrap:anywhere]">{{ ev.place }}</span>
          </li>
          <li v-if="ev.rsvp && ev.rsvpUntil" class="flex items-start gap-2">
            <Icon name="clock" class="!h-5 !w-5 text-brand" />
            <span>{{ t('events.deadline', { date: fullTime(ev.rsvpUntil, t) }) }}</span>
          </li>
        </ul>

        <p
          v-if="ev.description"
          class="card whitespace-pre-line text-sm leading-relaxed [overflow-wrap:anywhere]"
          data-testid="event-body"
        >
          {{ ev.description }}
        </p>

        <section v-if="ev.rsvp" class="card space-y-3" data-testid="event-rsvp">
          <h3 class="font-semibold">{{ t('events.question') }}</h3>
          <div
            v-for="c in ev.children"
            :key="c.linkId"
            class="space-y-1.5"
            role="group"
            :aria-label="`${c.fullName}, ${c.className}`"
            :data-testid="`event-child-${c.linkId}`"
          >
            <p v-if="ev.children.length > 1" class="text-sm font-medium">
              {{ c.fullName }} · {{ c.className }}
            </p>
            <div class="grid grid-cols-2 gap-2">
              <button
                v-for="a in ANSWERS"
                :key="a"
                type="button"
                class="btn !px-2 text-sm"
                :class="c.answer === a ? 'bg-brand text-brand-fg' : 'border border-line bg-surface'"
                :aria-pressed="c.answer === a"
                :disabled="!ev.canAnswer || !!saving"
                :data-testid="`event-${a}-${c.linkId}`"
                @click="answer(c.linkId, a)"
              >
                <Icon v-if="c.answer === a" name="check" class="!h-4 !w-4" />{{ t(`events.${a}`) }}
              </button>
            </div>
          </div>
          <p v-if="saveError" class="err" role="alert">{{ t(saveError) }}</p>
          <p v-if="ev.canAnswer" class="text-xs text-fg-soft">{{ t('events.hint') }}</p>
          <p v-else class="text-sm text-fg-soft" role="status" data-testid="event-closed">
            {{ t(closedReason(ev)) }}
          </p>
        </section>
      </article>
    </StateBox>
  </div>
</template>
