<script setup lang="ts">
import { computed } from 'vue'
import { maskPhone, onlyLocalDigits } from '@/lib/phone'

const props = defineProps<{
  modelValue: string
  id?: string
  invalid?: boolean
  ariaLabel?: string
}>()
const emit = defineEmits<{ 'update:modelValue': [v: string] }>()

const shown = computed(() => maskPhone(props.modelValue))

function onInput(e: Event) {
  const el = e.target as HTMLInputElement
  const digits = onlyLocalDigits(el.value)
  emit('update:modelValue', digits)
  el.value = maskPhone(digits)
}
</script>

<template>
  <div
    class="flex min-h-12 items-center rounded-xl border bg-surface px-4 focus-within:ring-2 focus-within:ring-brand"
    :class="invalid ? 'border-bad' : 'border-line'"
  >
    <span class="select-none pr-2 text-base font-semibold text-fg-soft" aria-hidden="true"
      >+998</span
    >
    <input
      :id="id"
      :value="shown"
      type="tel"
      inputmode="numeric"
      autocomplete="tel-national"
      placeholder="90 123 45 67"
      maxlength="12"
      :aria-label="ariaLabel"
      :aria-invalid="invalid ? 'true' : 'false'"
      class="min-h-11 w-full bg-transparent text-base text-fg outline-none placeholder:text-fg-soft"
      @input="onInput"
    />
  </div>
</template>
