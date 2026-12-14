<script setup lang="ts">
import { nextTick, ref, useId, watch } from 'vue'
import { X } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import TeacherDetailPane from '@/components/teacherActivity/TeacherDetailPane.vue'
import { useBodyLock } from '@/composables/useBodyLock'
import type { DateRange } from '@/utils/teacherActivity'

const props = defineProps<{
  /** null = yopiq */
  teacherId: string | null
  range: DateRange
  threshold: number
}>()
const emit = defineEmits<{ close: []; 'add-leave': [teacherId: string, teacherName: string] }>()

const { t } = useI18n()
const titleId = useId()
const panel = ref<HTMLElement | null>(null)
const pane = ref<InstanceType<typeof TeacherDetailPane> | null>(null)
const bodyLock = useBodyLock()
let previouslyFocused: HTMLElement | null = null

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

watch(
  () => props.teacherId,
  async (id, old) => {
    bodyLock.set(!!id)
    if (id && !old) {
      previouslyFocused = document.activeElement as HTMLElement | null
      await nextTick()
      panel.value?.focus()
    } else if (!id && old) {
      previouslyFocused?.focus?.()
      previouslyFocused = null
    }
  },
  { immediate: true },
)

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.stopPropagation()
    emit('close')
    return
  }
  if (e.key !== 'Tab' || !panel.value) return
  const nodes = Array.from(panel.value.querySelectorAll<HTMLElement>(FOCUSABLE))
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

defineExpose({ reload: () => pane.value?.reload() })
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition duration-150"
      enter-from-class="opacity-0"
      leave-active-class="transition duration-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="teacherId"
        class="fixed inset-0 z-40 flex justify-end bg-[rgb(0_0_0/0.5)]"
        data-testid="detail-drawer-root"
        @mousedown.self="emit('close')"
        @keydown="onKeydown"
      >
        <aside
          ref="panel"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="titleId"
          tabindex="-1"
          class="flex h-full w-full flex-col border-border bg-surface shadow-xl outline-none sm:max-w-md sm:border-l"
          data-testid="detail-drawer"
        >
          <header class="flex shrink-0 items-center justify-between gap-3 px-4 pb-1 pt-3">
            <h2 :id="titleId" class="text-xs font-semibold uppercase tracking-wide text-fg-muted">
              {{ t('teacherActivity.pane.title') }}
            </h2>
            <button
              type="button"
              class="shrink-0 rounded-lg p-1.5 text-fg-muted hover:bg-surface-muted hover:text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
              :aria-label="t('teacherActivity.drawer.close')"
              data-testid="drawer-close"
              @click="emit('close')"
            >
              <X class="h-5 w-5" aria-hidden="true" />
            </button>
          </header>
          <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">
            <TeacherDetailPane
              ref="pane"
              :teacher-id="teacherId"
              :range="range"
              :threshold="threshold"
              :can-manage="true"
              @add-leave="(id, name) => emit('add-leave', id, name)"
            />
          </div>
        </aside>
      </div>
    </Transition>
  </Teleport>
</template>
