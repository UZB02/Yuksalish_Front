<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import PageHead from '@/components/PageHead.vue'
import AnnouncementGallery from '@/components/AnnouncementGallery.vue'
import StateBox from '@/components/StateBox.vue'
import { audienceLabel, authorLabel, fullTime, hhmm } from '@/lib/announcements'
import { dayMonth, toYmd } from '@/lib/dates'
import { errKey } from '@/lib/errors'
import { api, isNotFound } from '@/lib/http'
import type { Announcement } from '@/lib/types'
import { refreshUnread } from '@/stores/announcements'

const { t } = useI18n()
const route = useRoute()
const id = computed(() => String(route.params.id ?? ''))

const a = ref<Announcement | null>(null)
const loading = ref(true)
const notFound = ref(false)
const error = ref(false)
const acking = ref(false)
const ackError = ref('')

async function load() {
  loading.value = true
  error.value = false
  notFound.value = false
  try {
    a.value = await api<Announcement>(`/parent/announcements/${id.value}`)
    // Ochilganda "o'qildi" bo'ladi; tarmoq xatosi sahifani buzmaydi
    if (!a.value.read) void markRead()
  } catch (e) {
    a.value = null
    if (isNotFound(e)) notFound.value = true
    else error.value = true
  } finally {
    loading.value = false
  }
}

async function markRead() {
  try {
    const r = await api<Announcement>(`/parent/announcements/${id.value}/read`, { method: 'POST' })
    if (a.value) a.value = { ...a.value, read: r.read, readAt: r.readAt }
  } catch {
    /* keyingi ochilishda qayta uriniladi */
  } finally {
    void refreshUnread()
  }
}

async function acknowledge() {
  if (acking.value || !a.value || a.value.acknowledged) return
  acking.value = true
  ackError.value = ''
  try {
    const r = await api<Announcement>(`/parent/announcements/${id.value}/ack`, { method: 'POST' })
    if (a.value)
      a.value = { ...a.value, acknowledged: true, ackAt: r.ackAt, read: true, readAt: r.readAt }
    void refreshUnread()
  } catch (e) {
    ackError.value = errKey(e)
  } finally {
    acking.value = false
  }
}

/**
 * Rasm URL lari 10 daqiqa yashaydi: xato bo'lsa e'lon bir marta qayta olinadi (faqat rasmlar
 * almashtiriladi, o'qildi/tanishdim holati o'zgarmaydi).
 */
let imagesRefreshed = false
async function refreshImages() {
  if (imagesRefreshed) return
  imagesRefreshed = true
  try {
    const fresh = await api<Announcement>(`/parent/announcements/${id.value}`)
    if (a.value) a.value = { ...a.value, images: fresh.images }
  } catch {
    /* rasm xatosi ko'rsatilaveradi */
  }
}

onMounted(load)

const validity = computed(() => {
  const x = a.value
  if (!x?.expiresAt) return null
  const date = dayMonth(toYmd(x.expiresAt), t)
  return x.expired ? t('ann.expired') : t('ann.validUntil', { date })
})
const audience = computed(() => (a.value ? audienceLabel(a.value, t) : ''))
</script>

<template>
  <div class="space-y-4">
    <PageHead :title="t('ann.one')" back no-bell />

    <StateBox
      :loading="loading"
      :error="error"
      :empty="notFound"
      :empty-text="t('ann.notFound')"
      @retry="load()"
    >
      <article v-if="a" class="space-y-4">
        <div class="card space-y-3 !rounded-[24px] !p-5" data-testid="ann-detail">
          <div class="flex flex-wrap items-center gap-2">
            <span
              v-if="a.importance === 'important'"
              class="rounded-full bg-bad/10 px-2.5 py-1 text-xs font-bold uppercase text-bad"
              >{{ t('ann.important') }}</span
            >
            <span
              v-if="audience"
              class="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-brand"
              >{{ audience }}</span
            >
          </div>
          <h2 class="text-2xl font-bold leading-tight [overflow-wrap:anywhere]">{{ a.title }}</h2>
          <p class="text-xs font-medium text-fg-soft">
            <template v-if="a.schoolName">{{ a.schoolName }} · </template>{{ authorLabel(a, t)
            }}<br />{{ fullTime(a.createdAt, t) }}
          </p>
          <hr class="border-line" />
          <AnnouncementGallery
            v-if="a.images?.length"
            :images="a.images"
            :title="a.title"
            @expired="refreshImages"
          />
          <p
            class="whitespace-pre-line leading-relaxed [overflow-wrap:anywhere]"
            data-testid="ann-body"
          >
            {{ a.body }}
          </p>
          <p
            v-if="validity"
            class="self-start rounded-xl bg-warn/15 px-3 py-1.5 text-xs font-semibold text-warn"
            :class="a.expired ? 'opacity-80' : ''"
            data-testid="ann-validity"
          >
            {{ validity }}
          </p>
        </div>

        <p
          v-if="a.acknowledged"
          class="rounded-full bg-muted py-3.5 text-center font-bold text-brand"
          role="status"
          data-testid="ann-acked"
        >
          ✓ {{ t('ann.acked') }}<template v-if="a.ackAt"> · {{ hhmm(a.ackAt) }}</template>
        </p>
        <button
          v-else
          type="button"
          class="btn-primary w-full !rounded-full"
          :disabled="acking"
          data-testid="ann-ack"
          @click="acknowledge"
        >
          ✓ {{ t('ann.ack') }}
        </button>
        <p v-if="ackError" class="err" role="alert">{{ t(ackError) }}</p>
      </article>
    </StateBox>
  </div>
</template>
