<script setup lang="ts">
import { nextTick, ref, useId, watch } from 'vue'
import { X } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { useBodyLock } from '@/composables/useBodyLock'

const props = defineProps<{ open: boolean; title: string; description?: string }>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const titleId = useId()
const panel = ref<HTMLElement | null>(null)
const bodyLock = useBodyLock()
let previouslyFocused: HTMLElement | null = null

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

watch(
  () => props.open,
  async (isOpen, was) => {
    bodyLock.set(isOpen)
    if (isOpen && !was) {
      previouslyFocused = document.activeElement as HTMLElement | null
      await nextTick()
      const first = panel.value?.querySelector<HTMLElement>('input, select, textarea')
      ;(first ?? panel.value)?.focus()
    } else if (!isOpen && was) {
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
        v-if="open"
        class="fixed inset-0 z-50 flex justify-end bg-slate-950/50"
        data-testid="side-drawer-root"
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
          data-testid="side-drawer"
        >
          <header
            class="flex shrink-0 items-start justify-between gap-3 border-b border-border px-5 py-4"
          >
            <div class="min-w-0">
              <h2 :id="titleId" class="text-base font-semibold text-fg">{{ title }}</h2>
              <p v-if="description" class="mt-0.5 text-[13px] text-fg-muted">{{ description }}</p>
            </div>
            <button
              type="button"
              class="shrink-0 rounded-lg p-1.5 text-fg-muted hover:bg-surface-muted hover:text-fg"
              :aria-label="t('common.close')"
              data-testid="side-drawer-close"
              @click="emit('close')"
            >
              <X class="h-5 w-5" aria-hidden="true" />
            </button>
          </header>
          <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
            <slot />
          </div>
          <footer
            v-if="$slots.footer"
            class="flex shrink-0 flex-col-reverse gap-2 border-t border-border px-5 py-3 sm:flex-row sm:justify-end"
          >
            <slot name="footer" />
          </footer>
        </aside>
      </div>
    </Transition>
  </Teleport>
</template>
