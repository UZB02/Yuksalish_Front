<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronLeft, ChevronRight, Plus, X } from 'lucide-vue-next'
import { parentAnnouncementsApi } from '@/api/parentAnnouncements.api'
import { toApiError } from '@/api/errors'
import {
  IMAGE_ACCEPT,
  IMAGE_MAX_BYTES,
  IMAGE_MAX_COUNT,
  imageUploadErrorKind,
  validateImageFile,
} from '@/utils/announcementImages'
import { errorMessage } from '@/utils/errors'
import { formatBytes } from '@/utils/importFile'

export interface ReadyImage {
  id: string
  w: number
  h: number
  size: number
  /** Foydalanuvchi tanlagan faylning mahalliy ko'rinishi (objectURL) */
  previewUrl: string
}

interface Tile {
  key: number
  name: string
  file: File | null
  previewUrl: string
  status: 'queued' | 'uploading' | 'ready' | 'error'
  progress: number
  error: string
  id: string
  w: number
  h: number
  size: number
  removed: boolean
}

const emit = defineEmits<{
  'update:modelValue': [images: ReadyImage[]]
  /** busy: yuklanayotgan/navbatdagi rasm bor; hasError: xato rasm turibdi */
  state: [state: { busy: boolean; hasError: boolean }]
}>()

const { t } = useI18n()
const tiles = ref<Tile[]>([])
const notice = ref('')
const dragging = ref(false)
const input = ref<HTMLInputElement | null>(null)
let nextKey = 1
let discarded = false
let running = false
const queue: Tile[] = []

const activeCount = computed(() => tiles.value.filter((x) => x.status !== 'error').length)
const canAdd = computed(() => activeCount.value < IMAGE_MAX_COUNT)

function makePreview(file: File): string {
  return typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : ''
}
function revoke(url: string) {
  if (url && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url)
}

function publish() {
  const ready = tiles.value
    .filter((x) => x.status === 'ready')
    .map((x) => ({ id: x.id, w: x.w, h: x.h, size: x.size, previewUrl: x.previewUrl }))
  emit('update:modelValue', ready)
  emit('state', {
    busy: tiles.value.some((x) => x.status === 'queued' || x.status === 'uploading'),
    hasError: tiles.value.some((x) => x.status === 'error'),
  })
}

function uploadErrorText(e: unknown): string {
  const kind = imageUploadErrorKind(e)
  return kind === 'other'
    ? errorMessage(toApiError(e), t)
    : t(`parents.announcements.compose.images.err.${kind}`)
}

async function pump() {
  if (running) return
  running = true
  while (queue.length) {
    const tile = queue.shift()!
    if (tile.removed || discarded || !tile.file) continue
    tile.status = 'uploading'
    publish()
    try {
      const res = await parentAnnouncementsApi.uploadImage(tile.file, (p) => {
        tile.progress = p
      })
      if (tile.removed || discarded) {
        void parentAnnouncementsApi.deleteImage(res.id).catch(() => {})
        continue
      }
      tile.id = res.id
      tile.w = res.w
      tile.h = res.h
      tile.size = res.size
      tile.file = null
      tile.status = 'ready'
    } catch (e) {
      if (tile.removed) continue
      tile.status = 'error'
      tile.error = `${tile.name}: ${uploadErrorText(e)}`
    }
    publish()
  }
  running = false
  publish()
}

function addFiles(list: FileList | File[] | null) {
  notice.value = ''
  if (!list) return
  discarded = false
  for (const file of Array.from(list)) {
    const problem = validateImageFile(file)
    const base: Tile = reactive({
      key: nextKey++,
      name: file.name,
      file,
      previewUrl: '',
      status: 'queued',
      progress: 0,
      error: '',
      id: '',
      w: 0,
      h: 0,
      size: file.size,
      removed: false,
    })
    if (problem) {
      base.status = 'error'
      base.file = null
      base.error = t(`parents.announcements.compose.images.err.${problem}`, {
        name: file.name,
        max: formatBytes(IMAGE_MAX_BYTES),
      })
      tiles.value.push(base)
      continue
    }
    if (!canAdd.value) {
      notice.value = t('parents.announcements.compose.images.err.limit', { max: IMAGE_MAX_COUNT })
      break
    }
    base.previewUrl = makePreview(file)
    tiles.value.push(base)
    queue.push(base)
  }
  publish()
  void pump()
}

function onPick(e: Event) {
  const el = e.target as HTMLInputElement
  addFiles(el.files)
  el.value = ''
}
function onDrop(e: DragEvent) {
  dragging.value = false
  addFiles(e.dataTransfer?.files ?? null)
}

function removeTile(tile: Tile) {
  tile.removed = true
  tiles.value = tiles.value.filter((x) => x.key !== tile.key)
  revoke(tile.previewUrl)
  if (tile.status === 'ready' && tile.id) {
    void parentAnnouncementsApi.deleteImage(tile.id).catch(() => {})
  }
  notice.value = ''
  publish()
}

function move(index: number, delta: -1 | 1) {
  const to = index + delta
  if (to < 0 || to >= tiles.value.length) return
  const arr = [...tiles.value]
  const [item] = arr.splice(index, 1)
  arr.splice(to, 0, item!)
  tiles.value = arr
  publish()
}

/** Forma yuborilgach: rasmlar e'longa bog'langan, serverdagi nusxalarga tegilmaydi */
function reset() {
  discarded = true
  queue.length = 0
  for (const x of tiles.value) {
    x.removed = true
    revoke(x.previewUrl)
  }
  tiles.value = []
  notice.value = ''
  publish()
}

/** Oyna bekor qilinganda: yuklangan (pending) rasmlar best-effort o'chiriladi */
async function discard() {
  const ids = tiles.value.filter((x) => x.status === 'ready' && x.id).map((x) => x.id)
  reset()
  await Promise.all(ids.map((id) => parentAnnouncementsApi.deleteImage(id).catch(() => {})))
}

defineExpose({ discard, reset })

onBeforeUnmount(() => {
  discarded = true
  queue.length = 0
  for (const x of tiles.value) revoke(x.previewUrl)
})
</script>

<template>
  <div data-testid="image-picker">
    <div class="mb-1.5 flex flex-wrap items-baseline gap-x-2 text-sm font-medium text-fg">
      <span id="announce-images-label">{{ t('parents.announcements.compose.images.title') }}</span>
      <span class="text-xs font-normal text-fg-muted" data-testid="image-counter">
        {{
          t('parents.announcements.compose.images.counter', {
            n: activeCount,
            max: IMAGE_MAX_COUNT,
          })
        }}
        · {{ t('parents.announcements.compose.images.formats') }}
      </span>
    </div>
    <div
      class="rounded-xl border-2 border-dashed p-3 transition-colors"
      :class="dragging ? 'border-primary-500 bg-primary-50' : 'border-border bg-surface-muted'"
      data-testid="image-drop"
      @dragenter.prevent="dragging = true"
      @dragover.prevent="dragging = true"
      @dragleave.prevent="dragging = false"
      @drop.prevent="onDrop"
    >
      <ul
        class="flex flex-wrap gap-2"
        role="list"
        aria-labelledby="announce-images-label"
        data-testid="image-tiles"
      >
        <li
          v-for="(tile, i) in tiles"
          :key="tile.key"
          class="relative h-24 w-24 overflow-hidden rounded-lg border"
          :class="
            tile.status === 'error' ? 'border-danger bg-danger-soft' : 'border-border bg-surface'
          "
          :data-testid="`image-tile-${tile.status}`"
        >
          <img
            v-if="tile.previewUrl && tile.status !== 'error'"
            :src="tile.previewUrl"
            :alt="tile.name"
            class="h-full w-full object-cover"
            :class="tile.status === 'ready' ? '' : 'opacity-50'"
          />
          <span
            v-if="tile.status === 'ready'"
            class="absolute left-1 top-1 rounded-md bg-surface/90 px-1.5 text-[10px] font-bold text-fg"
          >
            {{ t('parents.announcements.compose.images.position', { n: i + 1 }) }}
          </span>
          <span
            v-if="tile.status === 'queued'"
            class="absolute inset-0 grid place-items-center text-[11px] font-semibold text-fg"
          >
            {{ t('parents.announcements.compose.images.queued') }}
          </span>
          <template v-if="tile.status === 'uploading'">
            <span
              class="absolute inset-0 grid place-items-center text-[11px] font-semibold text-fg"
              role="status"
            >
              {{ t('parents.announcements.compose.images.uploading', { n: tile.progress }) }}
            </span>
            <span class="absolute inset-x-2 bottom-2 h-1.5 overflow-hidden rounded-full bg-border">
              <span
                class="block h-full bg-primary-600"
                :style="{ width: `${tile.progress}%` }"
              ></span>
            </span>
          </template>
          <span
            v-if="tile.status === 'error'"
            class="absolute inset-1.5 flex items-center text-[10.5px] font-semibold leading-tight text-danger"
            role="alert"
            data-testid="image-error"
          >
            {{ tile.error }}
          </span>
          <button
            type="button"
            class="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-slate-900/80 text-white hover:bg-danger focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
            :aria-label="t('parents.announcements.compose.images.remove', { name: tile.name })"
            data-testid="image-remove"
            @click="removeTile(tile)"
          >
            <X class="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <div
            v-if="tile.status === 'ready' && tiles.length > 1"
            class="absolute inset-x-1 bottom-1 flex justify-between"
          >
            <button
              type="button"
              class="grid h-6 w-6 place-items-center rounded-full bg-slate-900/80 text-white hover:bg-primary-600 disabled:opacity-30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
              :disabled="i === 0"
              :aria-label="t('parents.announcements.compose.images.moveLeft', { n: i + 1 })"
              data-testid="image-left"
              @click="move(i, -1)"
            >
              <ChevronLeft class="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              class="grid h-6 w-6 place-items-center rounded-full bg-slate-900/80 text-white hover:bg-primary-600 disabled:opacity-30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
              :disabled="i === tiles.length - 1"
              :aria-label="t('parents.announcements.compose.images.moveRight', { n: i + 1 })"
              data-testid="image-right"
              @click="move(i, 1)"
            >
              <ChevronRight class="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </li>
        <li v-if="canAdd">
          <button
            type="button"
            class="flex h-24 w-24 flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-primary-300 text-xs font-semibold text-primary-700 hover:bg-primary-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
            data-testid="image-add"
            @click="input?.click()"
          >
            <Plus class="h-5 w-5" aria-hidden="true" />
            {{ t('parents.announcements.compose.images.add') }}
          </button>
        </li>
      </ul>
      <input
        ref="input"
        type="file"
        class="hidden"
        multiple
        :accept="IMAGE_ACCEPT"
        tabindex="-1"
        aria-hidden="true"
        data-testid="image-input"
        @change="onPick"
      />
      <p v-if="notice" class="mt-2 text-xs text-danger" role="alert" data-testid="image-notice">
        {{ notice }}
      </p>
      <p class="mt-2 text-xs text-fg-muted">
        {{ t('parents.announcements.compose.images.hint') }}
      </p>
    </div>
  </div>
</template>
