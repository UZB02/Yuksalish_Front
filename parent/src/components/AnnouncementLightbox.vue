<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { downloadImage, imageFileName, resolveImageUrl } from '@/lib/images'
import type { AnnouncementImage } from '@/lib/types'
import Icon from './Icon.vue'

/** Rasmni to'liq ko'rish: chap/o'ng (tugma, klaviatura, swipe), Esc, "Saqlash" */
const props = defineProps<{ images: AnnouncementImage[]; index: number; title: string }>()
const emit = defineEmits<{
  close: []
  'update:index': [index: number]
  /** Rasm yoki yuklab olish xatosi: URL muddati o'tgan bo'lishi mumkin */
  expired: []
}>()
const { t } = useI18n()

const root = ref<HTMLElement | null>(null)
const closeBtn = ref<HTMLButtonElement | null>(null)
const saving = ref(false)
const saveError = ref(false)
const imgFailed = ref(false)
let previouslyFocused: HTMLElement | null = null
let prevOverflow = ''
let touchX = 0
let touchY = 0

const count = computed(() => props.images.length)
const current = computed(() => props.images[props.index])
const src = computed(() => resolveImageUrl(current.value?.url))

// yangi (yangilangan) URL kelsa qayta uriniladi
watch(src, () => {
  imgFailed.value = false
})

function go(delta: number) {
  const next = props.index + delta
  if (next < 0 || next >= count.value) return
  imgFailed.value = false
  saveError.value = false
  emit('update:index', next)
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.stopPropagation()
    emit('close')
  } else if (e.key === 'ArrowLeft') go(-1)
  else if (e.key === 'ArrowRight') go(1)
  else if (e.key === 'Tab' && root.value) {
    // fokus oyna ichida qoladi
    const nodes = Array.from(root.value.querySelectorAll<HTMLElement>('button:not([disabled])'))
    if (!nodes.length) return
    const first = nodes[0]!
    const last = nodes[nodes.length - 1]!
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }
}

function onTouchStart(e: TouchEvent) {
  const p = e.changedTouches[0]
  if (!p) return
  touchX = p.clientX
  touchY = p.clientY
}
function onTouchEnd(e: TouchEvent) {
  const p = e.changedTouches[0]
  if (!p) return
  const dx = p.clientX - touchX
  const dy = p.clientY - touchY
  // asosan gorizontal va kamida 50px
  if (Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1)
}

async function save() {
  const img = current.value
  if (!img || saving.value) return
  saving.value = true
  saveError.value = false
  try {
    await downloadImage(resolveImageUrl(img.url), imageFileName(props.title, props.index + 1))
  } catch {
    saveError.value = true
    emit('expired')
  } finally {
    saving.value = false
  }
}

function onImgError() {
  imgFailed.value = true
  emit('expired')
}

onMounted(async () => {
  previouslyFocused = document.activeElement as HTMLElement | null
  prevOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
  await nextTick()
  closeBtn.value?.focus()
})
onBeforeUnmount(() => {
  document.body.style.overflow = prevOverflow
  previouslyFocused?.focus?.()
})
</script>

<template>
  <Teleport to="body">
    <div
      ref="root"
      role="dialog"
      aria-modal="true"
      :aria-label="t('ann.img.viewer')"
      class="fixed inset-0 z-50 flex flex-col bg-black text-white"
      data-testid="lightbox"
      @keydown="onKey"
      @touchstart.passive="onTouchStart"
      @touchend.passive="onTouchEnd"
    >
      <div class="flex items-center gap-3 px-4 pb-2 pt-[max(1rem,env(safe-area-inset-top))]">
        <button
          ref="closeBtn"
          type="button"
          class="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10"
          :aria-label="t('common.close')"
          data-testid="lb-close"
          @click="emit('close')"
        >
          <Icon name="close" />
        </button>
        <span class="flex-1" />
        <span class="text-sm font-semibold" aria-live="polite" data-testid="lb-counter">
          {{ t('ann.img.counter', { n: index + 1, total: count }) }}
        </span>
      </div>

      <div class="relative flex min-h-0 flex-1 items-center justify-center">
        <img
          v-if="current && src && !imgFailed"
          :key="current.id"
          :src="src"
          :alt="t('ann.img.alt', { n: index + 1, total: count })"
          class="max-h-full max-w-full select-none object-contain"
          draggable="false"
          data-testid="lb-img"
          @error="onImgError"
        />
        <p v-else class="px-6 text-center text-sm text-white/80" role="alert" data-testid="lb-fail">
          {{ t('ann.img.loadFailed') }}
        </p>
        <button
          v-if="index > 0"
          type="button"
          class="absolute left-2 flex h-11 w-11 items-center justify-center rounded-full bg-black/50 hover:bg-white/20"
          :aria-label="t('ann.img.prev')"
          data-testid="lb-prev"
          @click="go(-1)"
        >
          <Icon name="back" />
        </button>
        <button
          v-if="index < count - 1"
          type="button"
          class="absolute right-2 flex h-11 w-11 items-center justify-center rounded-full bg-black/50 hover:bg-white/20"
          :aria-label="t('ann.img.next')"
          data-testid="lb-next"
          @click="go(1)"
        >
          <Icon name="chevron" />
        </button>
      </div>

      <div class="space-y-3 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3">
        <div v-if="count > 1" class="flex justify-center gap-1.5" aria-hidden="true">
          <span
            v-for="(img, i) in images"
            :key="img.id"
            class="h-1.5 w-1.5 rounded-full"
            :class="i === index ? 'bg-brand-soft' : 'bg-white/35'"
          />
        </div>
        <button
          type="button"
          class="btn w-full !rounded-full bg-brand-soft text-brand"
          :disabled="saving || !current"
          data-testid="lb-save"
          @click="save"
        >
          <Icon name="download" />
          {{ saving ? t('ann.img.saving') : t('ann.img.save') }}
        </button>
        <p v-if="saveError" class="text-center text-xs font-semibold text-white" role="alert">
          {{ t('ann.img.saveFailed') }}
        </p>
        <p v-else-if="count > 1" class="text-center text-[11px] text-white/60">
          {{ t('ann.img.hint') }}
        </p>
      </div>
    </div>
  </Teleport>
</template>
