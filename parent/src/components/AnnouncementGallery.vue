<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { resolveImageUrl } from '@/lib/images'
import type { AnnouncementImage } from '@/lib/types'
import AnnouncementLightbox from './AnnouncementLightbox.vue'

/**
 * Tafsilot galereyasi: 1 rasm to'liq kenglikda, 2 ta yonma-yon, 3+ katta + 2 kichik
 * (oxirgisida "+N"). Joy w/h bo'yicha oldindan band qilinadi: layout sakramaydi.
 */
const props = defineProps<{ images: AnnouncementImage[]; title: string }>()
const emit = defineEmits<{ expired: [] }>()
const { t } = useI18n()

const open = ref(false)
const index = ref(0)
const failed = ref<Record<string, boolean>>({})

const shown = computed(() => props.images.slice(0, 3))
const rest = computed(() => Math.max(0, props.images.length - 3))
const n = computed(() => shown.value.length)

/** Bitta rasm: haqiqiy nisbat, lekin juda uzun/past bo'lmasin (0.6 ... 2) */
const singleRatio = computed(() => {
  const i = props.images[0]
  if (!i || !i.w || !i.h) return '4 / 3'
  const r = Math.min(2, Math.max(0.6, i.w / i.h))
  return `${r}`
})

function show(i: number) {
  index.value = i
  open.value = true
}
function onError(id: string) {
  failed.value = { ...failed.value, [id]: true }
  emit('expired')
}
const srcOf = (img: AnnouncementImage) =>
  resolveImageUrl(n.value === 1 ? img.url : img.thumbUrl || img.url)
</script>

<template>
  <div v-if="images.length" data-testid="gallery">
    <ul
      class="grid gap-1 overflow-hidden rounded-2xl"
      :class="
        n === 1
          ? 'grid-cols-1'
          : n === 2
            ? 'grid-cols-2 [grid-auto-rows:minmax(0,1fr)]'
            : 'grid-cols-[2fr_1fr] grid-rows-2'
      "
      :style="
        n === 1
          ? { aspectRatio: singleRatio }
          : n === 2
            ? { aspectRatio: '2 / 1.4' }
            : { height: '220px' }
      "
      :aria-label="t('ann.img.gallery')"
    >
      <li
        v-for="(img, i) in shown"
        :key="img.id"
        class="relative min-h-0 overflow-hidden bg-muted"
        :class="n >= 3 && i === 0 ? 'row-span-2' : ''"
      >
        <button
          type="button"
          class="absolute inset-0 block h-full w-full"
          :aria-label="
            i === 2 && rest > 0 ? t('ann.img.more', { n: rest }) : t('ann.img.open', { n: i + 1 })
          "
          data-testid="gallery-tile"
          @click="show(i)"
        >
          <img
            v-if="srcOf(img) && !failed[img.id]"
            :src="srcOf(img)"
            alt=""
            loading="lazy"
            decoding="async"
            :width="img.w"
            :height="img.h"
            class="h-full w-full object-cover"
            @error="onError(img.id)"
          />
          <span
            v-if="i === 2 && rest > 0"
            class="absolute inset-0 grid place-items-center bg-black/45 text-xl font-extrabold text-white"
            data-testid="gallery-more"
            aria-hidden="true"
            >+{{ rest }}</span
          >
        </button>
      </li>
    </ul>
    <AnnouncementLightbox
      v-if="open"
      v-model:index="index"
      :images="images"
      :title="title"
      @close="open = false"
      @expired="emit('expired')"
    />
  </div>
</template>
