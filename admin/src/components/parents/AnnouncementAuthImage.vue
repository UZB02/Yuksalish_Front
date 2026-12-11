<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ImageOff } from 'lucide-vue-next'
import { parentAnnouncementsApi } from '@/api/parentAnnouncements.api'

/**
 * E'lon rasmi: `GET /parent-announcements/images/:id[/thumb]` Authorization talab qiladi,
 * shuning uchun <img src> emas, blob olinib objectURL beriladi (unmountda revoke).
 */
const props = withDefaults(defineProps<{ imageId: string; thumb?: boolean; alt: string }>(), {
  thumb: true,
})
const { t } = useI18n()

const url = ref('')
const failed = ref(false)
const loading = ref(false)
let seq = 0

function revoke() {
  if (url.value) URL.revokeObjectURL(url.value)
  url.value = ''
}

async function load() {
  const my = ++seq
  revoke()
  failed.value = false
  loading.value = true
  try {
    const blob = await parentAnnouncementsApi.imageBlob(props.imageId, props.thumb)
    if (my !== seq) return
    url.value = URL.createObjectURL(blob)
  } catch {
    if (my === seq) failed.value = true
  } finally {
    if (my === seq) loading.value = false
  }
}

watch(() => [props.imageId, props.thumb], load, { immediate: true })
onBeforeUnmount(() => {
  seq++
  revoke()
})
</script>

<template>
  <div class="h-full w-full">
    <div
      v-if="loading"
      class="h-full w-full animate-pulse bg-surface-muted"
      aria-hidden="true"
      data-testid="auth-image-loading"
    />
    <div
      v-else-if="failed"
      class="flex h-full w-full items-center justify-center bg-surface-muted text-fg-muted"
      role="img"
      :aria-label="t('parents.announcements.detail.imageFailed')"
      data-testid="auth-image-error"
    >
      <ImageOff class="h-5 w-5" aria-hidden="true" />
    </div>
    <img
      v-else-if="url"
      :src="url"
      :alt="alt"
      class="h-full w-full object-cover"
      loading="lazy"
      data-testid="auth-image"
    />
  </div>
</template>
